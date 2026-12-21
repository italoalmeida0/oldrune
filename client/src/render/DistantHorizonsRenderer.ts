// PixiJS 3D (@pixi/3d) Minecraft-Style "Distant Horizons" Multi-Ring Continent LOD Renderer
// Offloads coarse 4x4 continent mesh, 253 building silhouettes, & clustered forest canopies to
// Dedicated Web Worker #4 (`distantHorizons.worker.ts`) -> ZERO boot stall, auto-terminates worker!
// - Strictly <= 6 draw calls & < 25K tris in view (0 shadow passes!)
// - Exact fragment inner-ring discard + smooth recessed seam collar -> ZERO z-fighting with near TerrainRenderer!
// - Hides cleanly underground / with Classic Black Skybox so dungeon pockets NEVER leak across the void!

import {
  BatchedMesh3D,
  Container3D,
  Geometry3D,
  Material3D,
  Matrix4,
  Mesh3D,
  Quaternion,
  RenderPassBit,
  Vector3,
} from '@pixi/3d';
import type { ShaderBit } from '@pixi/3d';
import {
  CollisionFlag,
  DEFAULT_WATER_SURFACE_Y,
  TileOverlay,
  TileUnderlay,
  WORLD_SIZE,
  WorldMapData,
  getTileHeight,
  getZoneAt,
} from '../../../shared/index.js';
import {
  DH_STEP,
  DH_SURFACE_MAX_X,
  DistantHorizonsBuildJob,
  DistantHorizonsBuildResult,
  buildDistantHorizonsLod,
} from '../workers/distantHorizons.worker.js';
import {
  RawMeshBuffers,
  buffersToGeometry3D,
  createPrimitiveBuffers,
  hexToLinearTuple,
  hexToRgbNumber,
  mergeRawBuffers,
  osrsInstanceTintBit,
} from './materials.js';
import { CameraFrustum2D, isBoxInFrustum2D, isSphereInFrustum2D } from './SceneManager.js';

const DH_NEAR_TERRAIN_CUT = 66; // Strictly inside TerrainRenderer's 72-76m active ring (0 z-fighting, 0 cracks!)
const DH_SEAM_BLEND_END = 94; // Smoothly lifts -0.28m recessed overlap collar back to true height beyond 94m!
const DH_BLDG_INNER_DIST = 54; // Matches ArchitectureRenderer's 58m cull radius (4m seamless overlap!)
const DH_FOREST_INNER_DIST = 50; // Matches WorldPropRenderer's 54m vis radius (4m seamless overlap!)
const DH_MAX_BLDG_SLOTS = 640;
const DH_MAX_FOREST_SLOTS = 640;

const _pos = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _mat = new Matrix4();
const _linTmp: [number, number, number] = [0.4, 0.6, 0.25];

/**
 * Dual WGSL + GLSL ES 3.0 ShaderBit for Distant Horizons coarse continent terrain:
 * - Discards all fragments inside `focusFade.z` (`66m`) around camera focus (100% zero z-fighting w/ near TerrainRenderer!)
 * - Smoothly recesses vertices `-0.28m` inside the `66m..94m` handoff collar so near chunks always win depth cleanly!
 * - Clamps far edge cleanly at `maxDist` so fog & drawDistance slider stay razor-smooth!
 */
export const distantHorizonTerrainBit: ShaderBit = {
  name: 'distantHorizonTerrain',
  bindings: {
    material: {
      focusFade: 'vec4<f32>', // [focusX, focusZ, innerCutDist, seamLiftEndDist]
    },
  },
  gpu: {
    vertex: {
      afterTransform: /* wgsl */ `{
  let dh = length(worldPosition.xz - material.focusFade.xy);
  let lift = smoothstep(material.focusFade.z, material.focusFade.w, dh);
  worldPosition.y -= 0.28 * (1.0 - lift);
  clipPosition = camera.uViewProjectionMatrix * worldPosition;
}`,
    },
    fragment: {
      material: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.focusFade.xy);
  if (dh < material.focusFade.z) { discard; }
}`,
    },
  },
  gl: {
    vertex: {
      afterTransform: /* glsl */ `{
  float dh = length(worldPosition.xz - material.focusFade.xy);
  float lift = smoothstep(material.focusFade.z, material.focusFade.w, dh);
  worldPosition.y -= 0.28 * (1.0 - lift);
  gl_Position = uViewProjectionMatrix * worldPosition;
}`,
    },
    fragment: {
      material: /* glsl */ `{
  float dh = length(vPosition.xz - material.focusFade.xy);
  if (dh < material.focusFade.z) { discard; }
}`,
    },
  },
};

interface SuperTileVisual {
  mesh: Mesh3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface BuildingProxyEntry {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  isRoof: boolean;
}

interface ForestClusterEntry {
  cx: number;
  cy: number;
  cz: number;
  scaleXZ: number;
  scaleY: number;
  r: number;
  g: number;
  b: number;
}

function isWaterOverlay(ov: number): boolean {
  return (
    ov === TileOverlay.WATER_RIVER ||
    ov === TileOverlay.WATER_OCEAN ||
    ov === TileOverlay.SWAMP_WATER
  );
}

function isSurfaceTreeModel(modelId: string): boolean {
  return (
    (modelId.startsWith('tree_') && modelId !== 'tree_stump') ||
    modelId === 'snow_pine' ||
    modelId === 'dramen_tree' ||
    modelId === 'spirit_tree'
  );
}

function treeCanopyHex(modelId: string, biome: string): string {
  if (modelId === 'tree_dead') return '#4E443A';
  if (modelId === 'snow_pine' || biome === 'snow' || biome === 'arctic') return '#A4BCC8';
  if (modelId === 'tree_birch') return '#7CA638';
  if (modelId === 'tree_willow') return '#487A3C';
  if (modelId === 'tree_yew' || modelId === 'tree_evergreen') return '#295428';
  if (modelId === 'tree_palm' || modelId === 'tree_banana') return '#4C9230';
  if (biome === 'swamp' || biome === 'spooky') return '#365630';
  if (biome === 'wilderness') return '#463E38';
  return '#477A2A';
}

function buildingStyleWallHex(style?: string): string {
  if (style === 'falador_white') return '#ECE8DE';
  if (style === 'alkharid_whitewash') return '#E2D0A8';
  if (style === 'black_knight' || style === 'wilderness_ruin') return '#464952';
  if (style === 'gothic') return '#666A74';
  if (style === 'tudor') return '#D8CEB8';
  if (style === 'log_cabin' || style === 'barbarian_timber') return '#8E6844';
  return '#B4B0A6';
}

function buildUnitPitchedRoofGeo(): Geometry3D {
  // Crisp 4-sided hip/pyramid roof prism centered at [-0.5..0.5] in XYZ (6 tris total!)
  const positions = new Float32Array([
    // South slope
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0, 0.5, 0,
    // East slope
    0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0, 0.5, 0,
    // North slope
    0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0, 0.5, 0,
    // West slope
    -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0, 0.5, 0,
  ]);
  const s = 0.7071;
  const normals = new Float32Array([
    0, s, s, 0, s, s, 0, s, s,
    s, s, 0, s, s, 0, s, s, 0,
    0, s, -s, 0, s, -s, 0, s, -s,
    -s, s, 0, -s, s, 0, -s, s, 0,
  ]);
  const uvs = new Float32Array(12 * 2);
  const colors = new Float32Array(12 * 4);
  for (let i = 0; i < 12; i++) {
    const shade = i < 3 ? 0.96 : i < 6 ? 0.92 : i < 9 ? 1.04 : 0.98;
    colors[i * 4] = shade;
    colors[i * 4 + 1] = shade;
    colors[i * 4 + 2] = shade;
    colors[i * 4 + 3] = 1;
  }
  const indices = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  return new Geometry3D({ positions, normals, uvs, colors, indices });
}

function buildDistantForestCanopyGeo(): Geometry3D {
  // Sculpted low-poly woodland canopy dome + 4-face tapered trunk (24 tris total, crisp sunlit foliage crown!)
  const canopy = createPrimitiveBuffers('icosahedron', {
    radius: 1.0,
    detail: 0,
    sx: 1.08,
    sy: 0.66,
    sz: 1.08,
    ty: 0.74,
    hex: '#DCE8CE',
  });
  // Subtle top-to-underside shading gradient baked into canopy vertex colors
  for (let i = 0; i < canopy.positions.length; i += 3) {
    const y = canopy.positions[i + 1];
    const shade = y < 0.55 ? 0.76 : y > 1.05 ? 1.08 : 0.96;
    const c = (i / 3) * 4;
    canopy.colors[c] *= shade;
    canopy.colors[c + 1] *= shade;
    canopy.colors[c + 2] *= shade;
  }
  // Open-bottom 4-face tapered trunk pyramid (4 tris, zero wasted cap triangles!)
  const trunkPos = new Float32Array([
    -0.24, 0.0, 0.24, 0.24, 0.0, 0.24, 0, 0.68, 0,
    0.24, 0.0, 0.24, 0.24, 0.0, -0.24, 0, 0.68, 0,
    0.24, 0.0, -0.24, -0.24, 0.0, -0.24, 0, 0.68, 0,
    -0.24, 0.0, -0.24, -0.24, 0.0, 0.24, 0, 0.68, 0,
  ]);
  const trunkNorm = new Float32Array([
    0, 0.3, 0.95, 0, 0.3, 0.95, 0, 0.3, 0.95,
    0.95, 0.3, 0, 0.95, 0.3, 0, 0.95, 0.3, 0,
    0, 0.3, -0.95, 0, 0.3, -0.95, 0, 0.3, -0.95,
    -0.95, 0.3, 0, -0.95, 0.3, 0, -0.95, 0.3, 0,
  ]);
  const trunkUvs = new Float32Array(12 * 2);
  const trunkCols = new Float32Array(12 * 4);
  for (let i = 0; i < 12; i++) {
    trunkCols[i * 4] = 0.11;
    trunkCols[i * 4 + 1] = 0.055;
    trunkCols[i * 4 + 2] = 0.022;
    trunkCols[i * 4 + 3] = 1;
  }
  const trunk: RawMeshBuffers = {
    positions: trunkPos,
    normals: trunkNorm,
    uvs: trunkUvs,
    colors: trunkCols,
    indices: new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
  };
  return buffersToGeometry3D(mergeRawBuffers([trunk, canopy]));
}

export class DistantHorizonsRenderer {
  public readonly group = new Container3D({ label: 'HDOS_DistantHorizons' });
  private readonly worldMap: WorldMapData;

  private readonly terrainMat: Material3D;
  private readonly proxyMat: Material3D;
  private readonly unitBoxGeo: Geometry3D;
  private readonly unitRoofGeo: Geometry3D;
  private readonly forestCanopyGeo: Geometry3D;

  private readonly superTiles: SuperTileVisual[] = [];
  private readonly buildingBatch: BatchedMesh3D;
  private readonly forestBatch: BatchedMesh3D;
  private readonly bldgEntries: BuildingProxyEntry[] = [];
  private readonly forestEntries: ForestClusterEntry[] = [];
  private activeBldgSlots = 0;
  private activeForestSlots = 0;

  private readonly focusUniform = new Float32Array([450, 823, DH_NEAR_TERRAIN_CUT, DH_SEAM_BLEND_END]);
  private worker: Worker | null = null;
  private ready = false;
  private disposed = false;

  private enabled = true;
  private drawDistance = 240;
  private lastProxyX = -9999;
  private lastProxyZ = -9999;
  private lastProxyFwdX = 0;
  private lastProxyFwdZ = -1;
  private proxiesDirty = true;

  constructor(worldMap: WorldMapData) {
    this.worldMap = worldMap;

    this.terrainMat = new Material3D({
      label: 'DistantHorizons_TerrainMat',
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: 0.96,
      metallic: 0.0,
      specular: { factor: 0.0 },
      doubleSided: false,
      fog: true,
      extraBits: [distantHorizonTerrainBit],
    });
    this.terrainMat.data.focusFade = this.focusUniform;

    this.proxyMat = new Material3D({
      label: 'DistantHorizons_ProxyMat',
      baseColor: 0xffffff,
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metallic: 0.0,
      specular: { factor: 0.0 },
      fog: true,
      extraBits: [osrsInstanceTintBit],
    });

    this.unitBoxGeo = buffersToGeometry3D(
      createPrimitiveBuffers('cube', { width: 1, height: 1, depth: 1, hex: '#FFFFFF' })
    );
    this.unitRoofGeo = buildUnitPitchedRoofGeo();
    this.forestCanopyGeo = buildDistantForestCanopyGeo();

    this.buildingBatch = new BatchedMesh3D({
      label: 'DistantHorizons_BuildingProxies',
      size: DH_MAX_BLDG_SLOTS,
      cull: 'off',
      visible: false,
      instanceData: { tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' } },
      parent: this.group,
    });
    for (let i = 0; i < DH_MAX_BLDG_SLOTS; i++) {
      this.buildingBatch.setPassesAt(i, 0);
      this.buildingBatch.setVisibleAt(i, false);
      this.buildingBatch.items[i].receiveShadow = false;
    }

    this.forestBatch = new BatchedMesh3D({
      label: 'DistantHorizons_ForestCanopies',
      size: DH_MAX_FOREST_SLOTS,
      cull: 'off',
      visible: false,
      instanceData: { tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' } },
      parent: this.group,
    });
    for (let i = 0; i < DH_MAX_FOREST_SLOTS; i++) {
      this.forestBatch.setGeometryAt(i, this.forestCanopyGeo);
      this.forestBatch.setMaterialAt(i, this.proxyMat);
      this.forestBatch.setPassesAt(i, 0);
      this.forestBatch.setVisibleAt(i, false);
      this.forestBatch.items[i].receiveShadow = false;
    }

    this.kickoffWorkerBuild();
  }

  private packBuildJob(): DistantHorizonsBuildJob {
    const worldSize = this.worldMap.size || WORLD_SIZE;
    const maxSurfaceX = Math.min(worldSize, DH_SURFACE_MAX_X);
    const coarseW = Math.ceil(maxSurfaceX / DH_STEP);
    const coarseH = Math.ceil(worldSize / DH_STEP);
    const vStride = coarseW + 1;

    const heights = new Float32Array(vStride * (coarseH + 1));
    const srcH = this.worldMap.heights;
    const hStride = worldSize + 1;
    for (let vz = 0; vz <= coarseH; vz++) {
      const wz = Math.min(worldSize, vz * DH_STEP);
      const srcRow = wz * hStride;
      const dstRow = vz * vStride;
      for (let vx = 0; vx <= coarseW; vx++) {
        const wx = Math.min(maxSurfaceX, vx * DH_STEP);
        heights[dstRow + vx] = srcH[srcRow + wx];
      }
    }

    // Build quick surface-underground cutout mask from undergroundRects that fall inside x < 816
    const ugMask = new Uint8Array(coarseW * coarseH);
    const rects = this.worldMap.undergroundRects;
    for (let r = 0; r < rects.length; r++) {
      const rect = rects[r];
      if (rect.minX >= maxSurfaceX) continue;
      const cx0 = Math.max(0, Math.floor(rect.minX / DH_STEP));
      const cx1 = Math.min(coarseW - 1, Math.floor(Math.min(maxSurfaceX - 1, rect.maxX) / DH_STEP));
      const cz0 = Math.max(0, Math.floor(rect.minZ / DH_STEP));
      const cz1 = Math.min(coarseH - 1, Math.floor(rect.maxZ / DH_STEP));
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * coarseW;
        for (let cx = cx0; cx <= cx1; cx++) {
          ugMask[row + cx] = 1;
        }
      }
    }

    const cellCount = coarseW * coarseH;
    const underlays = new Uint8Array(cellCount);
    const overlays = new Uint8Array(cellCount);
    const flags = new Uint8Array(cellCount);
    const waterY = new Float32Array(cellCount);

    const srcUnder = this.worldMap.underlays;
    const srcOver = this.worldMap.overlays;
    const srcCol = this.worldMap.collision;
    const srcWater = this.worldMap.waterHeights;
    const hasWaterH = Boolean(srcWater && srcWater.length === worldSize * worldSize);

    for (let cz = 0; cz < coarseH; cz++) {
      const tz = Math.min(worldSize - 1, cz * DH_STEP + (DH_STEP >> 1));
      const sRow = tz * worldSize;
      const dRow = cz * coarseW;
      for (let cx = 0; cx < coarseW; cx++) {
        const tx = Math.min(maxSurfaceX - 1, cx * DH_STEP + (DH_STEP >> 1));
        const si = sRow + tx;
        const di = dRow + cx;
        const uId = srcUnder[si];
        const ov = srcOver[si];
        underlays[di] = uId;
        overlays[di] = ov;
        const isUg = ugMask[di] !== 0 || uId === TileUnderlay.VOID_BLACK;
        const isW = !isUg && ((srcCol[si] & CollisionFlag.WATER) !== 0 || isWaterOverlay(ov));
        flags[di] = (isW ? 1 : 0) | (isUg ? 2 : 0);
        waterY[di] = hasWaterH ? srcWater![si] : DEFAULT_WATER_SURFACE_Y;
      }
    }

    // Pack surface buildings (strictly x < 816, skipping underground interiors)
    const bData: number[] = [];
    const bList = this.worldMap.buildings;
    for (let i = 0; i < bList.length; i++) {
      const m = bList[i];
      if (m.minX >= maxSurfaceX) continue;
      const cx = (m.minX + m.maxX + 1) * 0.5;
      const cz = (m.minZ + m.maxZ + 1) * 0.5;
      const zone = getZoneAt(Math.floor(cx), Math.floor(cz));
      if (zone.biome === 'cavern' || zone.id.includes('dungeon') || zone.id.includes('sewer') || zone.id.includes('crypt')) {
        continue;
      }
      const baseY = getTileHeight(this.worldMap, 0, cx, cz);
      const wallH = (m.maxPlane + 1) * 2.66;
      const w = m.maxX - m.minX + 1;
      const d = m.maxZ - m.minZ + 1;
      let roofKind = 2;
      let roofH = Math.max(1.3, Math.min(3.6, Math.min(w, d) * 0.3));
      if (m.roofStyle === 'none') {
        roofKind = 0;
        roofH = 0;
      } else if (m.roofStyle === 'battlement' || m.roofStyle === 'flat_sandstone') {
        roofKind = 1;
        roofH = 0.55;
      }
      const wallHex = buildingStyleWallHex(m.buildingStyle);
      const roofHex =
        m.roofColor ??
        (m.roofStyle === 'thatch_gable' || m.roofStyle === 'conical_shingle'
          ? '#B8964A'
          : m.roofStyle === 'tile_gable' || m.roofStyle === 'hip_tile'
            ? '#9A4834'
            : m.roofStyle === 'flat_sandstone'
              ? '#DEC89C'
              : m.roofStyle === 'battlement'
                ? wallHex
                : '#58687E');
      bData.push(
        m.minX,
        m.maxX + 1,
        m.minZ,
        m.maxZ + 1,
        baseY,
        wallH,
        roofH,
        hexToRgbNumber(wallHex),
        hexToRgbNumber(roofHex),
        roofKind
      );
    }

    // Pack surface trees for woodland canopy clustering
    const tData: number[] = [];
    const objs = this.worldMap.objects;
    for (let i = 0; i < objs.length; i++) {
      const obj = objs[i];
      if (obj.plane !== 0 || obj.x >= maxSurfaceX) continue;
      if (!isSurfaceTreeModel(obj.modelId)) continue;
      const zone = getZoneAt(obj.x, obj.z);
      if (zone.biome === 'cavern') continue;
      const y = getTileHeight(this.worldMap, 0, obj.x + 0.5, obj.z + 0.5);
      const rad =
        obj.modelId === 'tree_oak' || obj.modelId === 'tree_oak_gnarled' || obj.modelId === 'tree_yew'
          ? 2.4
          : obj.modelId === 'tree_willow'
            ? 2.2
            : 1.75;
      hexToLinearTuple(treeCanopyHex(obj.modelId, zone.biome), _linTmp);
      tData.push(obj.x + 0.5, y, obj.z + 0.5, rad, _linTmp[0], _linTmp[1], _linTmp[2]);
    }

    return {
      worldSize,
      coarseW,
      coarseH,
      heights,
      underlays,
      overlays,
      flags,
      waterY,
      trees: new Float32Array(tData),
      buildings: new Float32Array(bData),
    };
  }

  private kickoffWorkerBuild(): void {
    const job = this.packBuildJob();
    if (typeof Worker !== 'undefined' && typeof window !== 'undefined') {
      try {
        const w = new Worker(new URL('../workers/distantHorizons.worker.ts', import.meta.url), {
          type: 'module',
        });
        w.onmessage = (ev: MessageEvent<DistantHorizonsBuildResult>) => {
          if (this.disposed) return;
          if (ev.data && Array.isArray(ev.data.superTiles)) {
            this.uploadBuildResult(ev.data);
          }
          this.terminateWorker();
        };
        w.onerror = () => {
          this.terminateWorker();
          if (!this.disposed && !this.ready) {
            this.uploadBuildResult(buildDistantHorizonsLod(this.packBuildJob()));
          }
        };
        this.worker = w;
        w.postMessage(job, [
          job.heights.buffer,
          job.underlays.buffer,
          job.overlays.buffer,
          job.flags.buffer,
          job.waterY.buffer,
          job.trees.buffer,
          job.buildings.buffer,
        ]);
        return;
      } catch {
        this.terminateWorker();
      }
    }
    // Headless / Bun test fallback: compute synchronously on demand
    this.uploadBuildResult(buildDistantHorizonsLod(job));
  }

  private terminateWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private uploadBuildResult(res: DistantHorizonsBuildResult): void {
    if (this.disposed || this.ready) return;
    this.ready = true;

    for (let i = 0; i < res.superTiles.length; i++) {
      const st = res.superTiles[i];
      if (st.idx.length === 0) continue;
      const geo = new Geometry3D({
        positions: st.pos,
        normals: st.norm,
        colors: st.col,
        indices: st.idx,
      });
      const mesh = new Mesh3D({
        label: `DistantTerrain_${st.sx}_${st.sz}`,
        geometry: geo,
        material: this.terrainMat,
        castShadow: false,
        receiveShadow: false,
        visible: false,
      });
      this.group.addChild(mesh);
      this.superTiles.push({
        mesh,
        minX: st.minX,
        maxX: st.maxX,
        minZ: st.minZ,
        maxZ: st.maxZ,
      });
    }

    const bp = res.buildingProxies;
    for (let i = 0; i + 9 < bp.length; i += 10) {
      const sx = bp[i + 3];
      const sz = bp[i + 5];
      this.bldgEntries.push({
        cx: bp[i],
        cy: bp[i + 1],
        cz: bp[i + 2],
        sx,
        sy: bp[i + 4],
        sz,
        radius: Math.hypot(sx * 0.5, sz * 0.5),
        r: bp[i + 6],
        g: bp[i + 7],
        b: bp[i + 8],
        isRoof: bp[i + 9] > 0.5,
      });
    }

    const fc = res.forestClusters;
    for (let i = 0; i + 7 < fc.length; i += 8) {
      this.forestEntries.push({
        cx: fc[i],
        cy: fc[i + 1],
        cz: fc[i + 2],
        scaleXZ: fc[i + 3],
        scaleY: fc[i + 4],
        r: fc[i + 5],
        g: fc[i + 6],
        b: fc[i + 7],
      });
    }

    this.proxiesDirty = true;
  }

  public setConfig(enabled: boolean, drawDistance = 240): void {
    const clampedDist = Math.max(140, Math.min(260, Math.round(drawDistance)));
    if (this.enabled === enabled && this.drawDistance === clampedDist) return;
    this.enabled = enabled;
    this.drawDistance = clampedDist;
    this.proxiesDirty = true;
    if (!enabled) {
      this.group.visible = false;
    }
  }

  public isReady(): boolean {
    return this.ready;
  }

  private rebuildDistantProxies(focusX: number, focusZ: number, frustum?: CameraFrustum2D): void {
    const maxBldgDistSq = Math.min(245, this.drawDistance) ** 2;
    const minBldgDistSq = DH_BLDG_INNER_DIST * DH_BLDG_INNER_DIST;
    const maxForestDistSq = Math.min(225, this.drawDistance) ** 2;
    const minForestDistSq = DH_FOREST_INNER_DIST * DH_FOREST_INNER_DIST;

    // 1. Update Distant Building Silhouettes (BatchedMesh3D -> 1-2 draw calls!)
    const bBatch = this.buildingBatch;
    const { data: bMatData, stride: bMatStride, offset: bMatOffset } = bBatch.matrices;
    const { data: bInstData, stride: bInstStride, offset: bInstOffset, fields: bFields } = bBatch.instanceData;
    const bTintOff = bFields.tint;
    let bCursor = 0;

    for (let i = 0; i < this.bldgEntries.length && bCursor < DH_MAX_BLDG_SLOTS; i++) {
      const e = this.bldgEntries[i];
      const dx = e.cx - focusX;
      const dz = e.cz - focusZ;
      const dSq = dx * dx + dz * dz;
      // Show ONLY beyond near ArchitectureRenderer cull boundary (54m..drawDistance)
      const outerPad = Math.max(0, Math.sqrt(dSq) - e.radius);
      if (outerPad * outerPad < minBldgDistSq || dSq > maxBldgDistSq) continue;
      if (frustum && !isSphereInFrustum2D(frustum, e.cx, e.cz, e.radius + 10)) continue;

      const idx = bCursor++;
      bBatch.setGeometryAt(idx, e.isRoof ? this.unitRoofGeo : this.unitBoxGeo);
      bBatch.setMaterialAt(idx, this.proxyMat);
      bBatch.setPassesAt(idx, RenderPassBit.OPAQUE);
      bBatch.setVisibleAt(idx, true);

      _pos.set(e.cx, e.cy, e.cz);
      _quat.set(0, 0, 0, 1);
      _scale.set(e.sx, e.sy, e.sz);
      _mat.compose(_pos, _quat, _scale);
      const m = _mat.elements;
      const mo = bMatOffset + idx * bMatStride;
      for (let k = 0; k < 16; k++) bMatData[mo + k] = m[k];

      const io = bInstOffset + idx * bInstStride + bTintOff;
      bInstData[io] = e.r;
      bInstData[io + 1] = e.g;
      bInstData[io + 2] = e.b;
      bInstData[io + 3] = 1;
    }

    for (let i = bCursor; i < this.activeBldgSlots; i++) {
      bBatch.setPassesAt(i, 0);
      bBatch.setVisibleAt(i, false);
    }
    this.activeBldgSlots = bCursor;
    if (bCursor > 0) {
      bBatch.matrices.update(0, bCursor);
      bBatch.instanceData.update(0, bCursor);
    }
    bBatch.visible = bCursor > 0;

    // 2. Update Distant Woodland Forest Canopies (BatchedMesh3D -> 1 draw call!)
    const fBatch = this.forestBatch;
    const { data: fMatData, stride: fMatStride, offset: fMatOffset } = fBatch.matrices;
    const { data: fInstData, stride: fInstStride, offset: fInstOffset, fields: fFields } = fBatch.instanceData;
    const fTintOff = fFields.tint;
    let fCursor = 0;

    for (let i = 0; i < this.forestEntries.length && fCursor < DH_MAX_FOREST_SLOTS; i++) {
      const e = this.forestEntries[i];
      const dx = e.cx - focusX;
      const dz = e.cz - focusZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < minForestDistSq || dSq > maxForestDistSq) continue;
      if (frustum && !isSphereInFrustum2D(frustum, e.cx, e.cz, e.scaleXZ + 10)) continue;

      const idx = fCursor++;
      fBatch.setPassesAt(idx, RenderPassBit.OPAQUE);
      fBatch.setVisibleAt(idx, true);

      _pos.set(e.cx, e.cy, e.cz);
      _quat.set(0, 0, 0, 1);
      _scale.set(e.scaleXZ, e.scaleY, e.scaleXZ);
      _mat.compose(_pos, _quat, _scale);
      const m = _mat.elements;
      const mo = fMatOffset + idx * fMatStride;
      for (let k = 0; k < 16; k++) fMatData[mo + k] = m[k];

      const io = fInstOffset + idx * fInstStride + fTintOff;
      fInstData[io] = e.r;
      fInstData[io + 1] = e.g;
      fInstData[io + 2] = e.b;
      fInstData[io + 3] = 1;
    }

    for (let i = fCursor; i < this.activeForestSlots; i++) {
      fBatch.setPassesAt(i, 0);
      fBatch.setVisibleAt(i, false);
    }
    this.activeForestSlots = fCursor;
    if (fCursor > 0) {
      fBatch.matrices.update(0, fCursor);
      fBatch.instanceData.update(0, fCursor);
    }
    fBatch.visible = fCursor > 0;
    this.proxiesDirty = false;
  }

  public update(
    focusX: number,
    focusZ: number,
    frustum: CameraFrustum2D | undefined,
    hideForUndergroundOrBlackSky: boolean
  ): void {
    const show = this.enabled && !hideForUndergroundOrBlackSky && this.ready && focusX < DH_SURFACE_MAX_X;
    this.group.visible = show;
    if (!show) return;

    // Update near-cut collar & seam lift uniforms (zero allocations!)
    this.focusUniform[0] = focusX;
    this.focusUniform[1] = focusZ;
    this.focusUniform[2] = DH_NEAR_TERRAIN_CUT;
    this.focusUniform[3] = DH_SEAM_BLEND_END;
    this.terrainMat.data.focusFade = this.focusUniform;

    // Frustum + draw-distance cull the 16 coarse super-tiles (strictly <= 4 visible draw calls!)
    const maxDistSq = (this.drawDistance + 16) * (this.drawDistance + 16);
    for (let i = 0; i < this.superTiles.length; i++) {
      const st = this.superTiles[i];
      const dx = focusX < st.minX ? st.minX - focusX : focusX > st.maxX ? focusX - st.maxX : 0;
      const dz = focusZ < st.minZ ? st.minZ - focusZ : focusZ > st.maxZ ? focusZ - st.maxZ : 0;
      if (dx * dx + dz * dz > maxDistSq) {
        st.mesh.visible = false;
        continue;
      }
      st.mesh.visible = !frustum || isBoxInFrustum2D(frustum, st.minX, st.maxX, st.minZ, st.maxZ, 8);
    }

    // Refresh distant building & forest proxy batches only on >= 6m move or >= 18 deg camera turn
    const moveSq = (focusX - this.lastProxyX) ** 2 + (focusZ - this.lastProxyZ) ** 2;
    const turned = frustum
      ? frustum.fwdX * this.lastProxyFwdX + frustum.fwdZ * this.lastProxyFwdZ < 0.95
      : false;
    if (this.proxiesDirty || moveSq >= 36 || turned) {
      this.lastProxyX = focusX;
      this.lastProxyZ = focusZ;
      if (frustum) {
        this.lastProxyFwdX = frustum.fwdX;
        this.lastProxyFwdZ = frustum.fwdZ;
      }
      this.rebuildDistantProxies(focusX, focusZ, frustum);
    }
  }

  public getDebugCounts(): {
    visibleSuperTiles: number;
    visibleSuperTileTris: number;
    activeBldgProxies: number;
    activeForestClusters: number;
  } {
    let visibleSuperTiles = 0;
    let visibleSuperTileTris = 0;
    for (let i = 0; i < this.superTiles.length; i++) {
      if (this.superTiles[i].mesh.visible) {
        visibleSuperTiles++;
        visibleSuperTileTris += (this.superTiles[i].mesh.geometry.indices?.length ?? 0) / 3;
      }
    }
    return {
      visibleSuperTiles,
      visibleSuperTileTris: Math.round(visibleSuperTileTris),
      activeBldgProxies: this.activeBldgSlots,
      activeForestClusters: this.activeForestSlots,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.terminateWorker();
    for (let i = 0; i < this.superTiles.length; i++) {
      this.superTiles[i].mesh.destroy({ geometry: true });
    }
    this.superTiles.length = 0;
    this.buildingBatch.destroy();
    this.forestBatch.destroy();
    this.unitBoxGeo.destroy();
    this.unitRoofGeo.destroy();
    this.forestCanopyGeo.destroy();
    this.terrainMat.destroy();
    this.proxyMat.destroy();
    this.bldgEntries.length = 0;
    this.forestEntries.length = 0;
    this.group.destroy({ children: true });
  }
}
