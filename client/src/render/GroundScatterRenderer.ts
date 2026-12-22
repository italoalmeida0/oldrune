// PixiJS 3D (@pixi/3d) HDOS GPU-Instanced Ground Foliage, Wildflowers, Pebbles, Ferns, Reeds,
// Lush Shrubs & Living Ambient Butterflies/Motes via BatchedMesh3D + ParticleContainer3D!
// Streams 16,100+ rich landscape micro-details around active chunks with GPU compute culling,
// per-instance LINEAR RGBA tinting (osrsInstanceTintBit), and zero-CPU wind sway (osrsFoliageSwayBit)!

import {
  BatchedMesh3D,
  Container3D,
  Geometry3D,
  Material3D,
  Matrix4,
  ParticleContainer3D,
  Quaternion,
  RenderPassBit,
  Vector3,
  packParticleColor,
} from '@pixi/3d';
import type { PointData3D } from '@pixi/3d';
import {
  CollisionFlag,
  Plane,
  TileOverlay,
  TileUnderlay,
  UNDERLAY_COLORS,
  WORLD_SIZE,
  WorldMapData,
  getTileHeight,
  getTileIndex,
} from '../../../shared/index.js';
import {
  RawMeshBuffers,
  buffersToGeometry3D,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  getSoftParticleTexture,
  hexToLinearTuple,
  mergeRawBuffers,
  osrsFoliageSwayBit,
  osrsInstanceTintBit,
  transformRawBuffers,
} from './materials.js';
import { CameraFrustum2D, isSphereInFrustum2D } from './SceneManager.js';

const SCATTER_CHUNK = 16;
const ACTIVE_RADIUS_CHUNKS = 5; // 11x11 grid filtered by 82m radius + 2D camera frustum (<= 7 GPU-instanced DC total, zero shadow pass!)
const SCATTER_MAX_DIST_SQ = 82 * 82;
const SCATTER_MID_DIST_SQ = 44 * 44;
const SCATTER_FAR_DIST_SQ = 64 * 64;
const REBUILD_FRAME_BUDGET_MS = 2.8;

const MAX_GRASS = 2600;
const MAX_FLOWERS = 950;
const MAX_PEBBLES = 600;
const MAX_FERNS = 420;
const MAX_REEDS = 420;
const MAX_SCRUB = 380;
const MAX_SHRUBS = 540;

const _pos = new Vector3();
const _quat = new Quaternion();
const _quatLean = new Quaternion();
const _scale = new Vector3();
const _mat = new Matrix4();
const _upAxis: PointData3D = { x: 0, y: 1, z: 0 };
const _leanAxis: PointData3D = { x: 1, y: 0, z: 0 };
const _linCol: [number, number, number] = [1, 1, 1];

interface ScatterLayer {
  batch: BatchedMesh3D;
  geometry: Geometry3D;
  max: number;
  activeCount: number;
  stageMatrices: Float32Array;
  stageTints: Float32Array;
  stageCount: number;
}

interface PendingScatterJob {
  chunks: Array<{ cx: number; cz: number; distSq: number }>;
  chunkIdx: number;
  focusX: number;
  focusZ: number;
  frustum: CameraFrustum2D | null;
}

function hash2(x: number, z: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth low-frequency organic patch noise (0..1) so wildflowers, lush grass & ferns grow in natural clustered drifts! */
function clusterNoise(x: number, z: number, period: number, seed: number): number {
  const gx = x / period;
  const gz = z / period;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function isWaterOverlay(ov: number): boolean {
  return (
    ov === TileOverlay.WATER_RIVER ||
    ov === TileOverlay.WATER_OCEAN ||
    ov === TileOverlay.SWAMP_WATER
  );
}

/**
 * Helper to create a curved 2-segment tapered botanical blade (5 verts, 3 tris) with smooth
 * root-to-tip linear vertex shading — replaces sharp 3-sided pyramids with lush HDOS meadow grass & ferns!
 */
function buildCurvedBlade(
  widthBase: number,
  widthMid: number,
  height: number,
  archOut: number,
  yaw: number,
  ox: number,
  oz: number,
  rootRgb: readonly [number, number, number],
  midRgb: readonly [number, number, number],
  tipRgb: readonly [number, number, number]
): RawMeshBuffers {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // Local tangent (blade width axis) = (-sin, 0, cos); outward arch axis = (cos, 0, sin)
  const tx = -sin;
  const tz = cos;

  const h1 = height * 0.52;
  const o1 = archOut * 0.34;
  const o2 = archOut;
  const w0 = widthBase * 0.5;
  const w1 = widthMid * 0.5;

  const positions = new Float32Array([
    ox - tx * w0, 0.0, oz - tz * w0,
    ox + tx * w0, 0.0, oz + tz * w0,
    ox + cos * o1 - tx * w1, h1, oz + sin * o1 - tz * w1,
    ox + cos * o1 + tx * w1, h1, oz + sin * o1 + tz * w1,
    ox + cos * o2, height, oz + sin * o2,
  ]);

  // Upward-and-outward normals so blades catch golden directional sun smoothly from all angles
  const nx = cos * 0.35;
  const ny = 0.93;
  const nz = sin * 0.35;
  const normals = new Float32Array([
    nx, ny, nz,
    nx, ny, nz,
    nx, ny, nz,
    nx, ny, nz,
    nx * 0.5, 0.98, nz * 0.5,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0.15, 0.55,
    0.85, 0.55,
    0.5, 1,
  ]);
  const colors = new Float32Array([
    rootRgb[0], rootRgb[1], rootRgb[2], 1,
    rootRgb[0], rootRgb[1], rootRgb[2], 1,
    midRgb[0], midRgb[1], midRgb[2], 1,
    midRgb[0], midRgb[1], midRgb[2], 1,
    tipRgb[0], tipRgb[1], tipRgb[2], 1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  return { positions, normals, uvs, colors, indices };
}

function buildGrassTuftGeo(): Geometry3D {
  // 2 lush curved, arched, tapered meadow blades (6 tris/tuft — crisp botanical silhouette at half the GPU triangle cost!)
  const parts: RawMeshBuffers[] = [];
  const specs: readonly [number, number, number, number, number][] = [
    // [yaw, height, archOut, ox, oz]
    [0.35, 0.24, 0.12, 0.02, 0.01],
    [2.65, 0.20, 0.11, -0.03, -0.02],
  ];
  for (let i = 0; i < specs.length; i++) {
    const [yaw, h, arch, ox, oz] = specs[i];
    parts.push(
      buildCurvedBlade(
        0.062,
        0.034,
        h,
        arch,
        yaw,
        ox,
        oz,
        [0.54, 0.62, 0.48],
        [0.92, 0.98, 0.86],
        [1.12, 1.15, 0.94]
      )
    );
  }
  return buffersToGeometry3D(mergeRawBuffers(parts), { extraBits: [osrsFoliageSwayBit] });
}

function buildFlowerGeo(): Geometry3D {
  // Delicate botanical wildflower cluster: 2 slender green stems + flat 4-petal star blossoms + warm center (-33% tris)!
  const parts: RawMeshBuffers[] = [];
  const flowers: readonly [number, number, number, number][] = [
    [-0.07, 0.15, -0.04, 0.088],
    [0.07, 0.18, 0.05, 0.095],
  ];
  for (let i = 0; i < flowers.length; i++) {
    const [ox, h, oz, petalR] = flowers[i];
    // Thin dark-green stem (tinted subtly; white instance tint preserves blossom brightness, so keep stem neutral-dark!)
    parts.push(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.008,
        radiusBottom: 0.012,
        height: h,
        radialSegments: 4,
        tx: ox,
        ty: h * 0.5,
        tz: oz,
        hex: '#5C7C46',
      })
    );
    // 4 flat sunlit petals forming a crisp blossom star
    for (let p = 0; p < 4; p++) {
      const ang = (p * Math.PI) * 0.5 + i * 0.45;
      parts.push(
        createPrimitiveBuffers('plane', {
          width: petalR * 0.72,
          height: petalR * 1.1,
          rx: -Math.PI * 0.5 + 0.18,
          ry: ang,
          tx: ox + Math.sin(ang) * petalR * 0.45,
          ty: h + 0.006,
          tz: oz + Math.cos(ang) * petalR * 0.45,
          hex: '#FFFFFF',
        })
      );
    }
    // Golden pollen center dot (crisp tilted quad -> 2 tris instead of 20-tri icosahedron, identical at 2cm!)
    parts.push(
      createPrimitiveBuffers('plane', {
        width: petalR * 0.48,
        height: petalR * 0.48,
        rx: -Math.PI * 0.5,
        ry: i * 0.7,
        tx: ox,
        ty: h + 0.015,
        tz: oz,
        hex: '#FFE066',
      })
    );
  }
  return buffersToGeometry3D(mergeRawBuffers(parts), { extraBits: [osrsFoliageSwayBit] });
}

function buildLushShrubGeo(): Geometry3D {
  // Low ~0.52x0.36m 3-lobe HDOS leafy shrub dome (-25% tris, lush organic silhouette!)
  const parts: RawMeshBuffers[] = [];
  const lobes: [number, number, number, number, number, number, string][] = [
    [0.0, 0.18, 0.0, 0.24, 0.17, 0.24, '#FFFFFF'],
    [-0.15, 0.12, 0.09, 0.18, 0.12, 0.17, '#D8E4CC'],
    [0.14, 0.13, -0.08, 0.18, 0.13, 0.17, '#E6EEDB'],
  ];
  for (let i = 0; i < lobes.length; i++) {
    const [ox, oy, oz, sx, sy, sz, hex] = lobes[i];
    parts.push(
      createPrimitiveBuffers('icosahedron', {
        radius: 1,
        detail: 0,
        sx,
        sy,
        sz,
        tx: ox,
        ty: oy,
        tz: oz,
        hex,
      })
    );
  }
  return buffersToGeometry3D(mergeRawBuffers(parts));
}

function buildPebbleGeo(): Geometry3D {
  const pebble = createPrimitiveBuffers('icosahedron', {
    radius: 0.095,
    detail: 0,
    sx: 1.3,
    sy: 0.52,
    sz: 0.95,
    ty: 0.032,
  });
  return buffersToGeometry3D(pebble);
}

function buildFernGeo(): Geometry3D {
  // Graceful 4-frond curved arching woodland fern rosette (low 0.18-0.24m height, -33% tris!)
  const parts: RawMeshBuffers[] = [];
  for (let i = 0; i < 4; i++) {
    const yaw = (i * Math.PI * 2) / 4 + (i % 2) * 0.18;
    const h = i % 2 === 0 ? 0.22 : 0.17;
    const arch = i % 2 === 0 ? 0.34 : 0.27;
    parts.push(
      buildCurvedBlade(
        0.105,
        0.075,
        h,
        arch,
        yaw,
        Math.cos(yaw) * 0.03,
        Math.sin(yaw) * 0.03,
        [0.48, 0.58, 0.44],
        [0.86, 0.96, 0.82],
        [1.06, 1.12, 0.90]
      )
    );
  }
  return buffersToGeometry3D(mergeRawBuffers(parts), { extraBits: [osrsFoliageSwayBit] });
}

function buildReedsGeo(): Geometry3D {
  // Slender dry-bank marsh cattails: 3 leaning green stalks + 2 dark velvety brown cattail heads (-40% tris)!
  const parts: RawMeshBuffers[] = [];
  for (let i = 0; i < 3; i++) {
    const h = 0.54 + (i % 3) * 0.11;
    const a = (i * Math.PI * 2) / 3 + 0.3;
    const rx = Math.cos(a) * 0.1;
    const rz = Math.sin(a) * 0.1;
    const stalk = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.012,
      radiusBottom: 0.022,
      height: h,
      radialSegments: 4,
      ty: h * 0.5,
      hex: '#D6E8C4',
    });
    transformRawBuffers(stalk, { rz: 0.09 * (i % 2 === 0 ? 1 : -1), tx: rx, tz: rz });
    parts.push(stalk);

    // Add iconic cylindrical brown cattail head on taller stalks
    if (i < 2) {
      const head = createPrimitiveBuffers('cylinder', {
        radiusTop: 0.029,
        radiusBottom: 0.029,
        height: 0.14,
        radialSegments: 4,
        ty: h - 0.11,
        hex: '#6B4226',
      });
      transformRawBuffers(head, { rz: 0.09, tx: rx, tz: rz });
      parts.push(head);
    }
  }
  return buffersToGeometry3D(mergeRawBuffers(parts), { extraBits: [osrsFoliageSwayBit] });
}

function buildScrubGeo(): Geometry3D {
  const parts: RawMeshBuffers[] = [];
  for (let i = 0; i < 3; i++) {
    const twig = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.011,
      radiusBottom: 0.024,
      height: 0.21,
      radialSegments: 4,
      ty: 0.105,
    });
    transformRawBuffers(twig, { rz: 0.56 });
    transformRawBuffers(twig, { ry: (i * Math.PI * 2) / 3 + 0.3 });
    parts.push(twig);
  }
  return buffersToGeometry3D(mergeRawBuffers(parts), { extraBits: [osrsFoliageSwayBit] });
}

const FLOWER_PALETTE = ['#F8F7EE', '#F6D64E', '#72A8F2', '#E86E84', '#C688EC', '#F4A658'] as const;
const MEADOW_GRASS_TINTS = ['#6B8D2C', '#587E26', '#7B9832', '#4F7424', '#8A9A38', '#60842A'] as const;

export class GroundScatterRenderer {
  public readonly group = new Container3D({ label: 'HDOS_GroundScatter' });
  private readonly worldMap: WorldMapData;

  private readonly foliageMat: Material3D;
  private readonly pebbleMat: Material3D;

  private readonly grassLayer: ScatterLayer;
  private readonly flowerLayer: ScatterLayer;
  private readonly pebbleLayer: ScatterLayer;
  private readonly fernLayer: ScatterLayer;
  private readonly reedLayer: ScatterLayer;
  private readonly scrubLayer: ScatterLayer;
  private readonly shrubLayer: ScatterLayer;

  // Delicate sunlit meadow pollen & golden fireflies via hardware ParticleContainer3D (1 draw call, hidden indoors!)
  private readonly moteContainer: ParticleContainer3D;
  private readonly motePhases: Float32Array;
  private readonly moteSizes: Float32Array;
  private readonly moteColors: Uint32Array;
  private readonly moteCount = 64;

  private lastCenterChunkX = -999;
  private lastCenterChunkZ = -999;
  private lastFrustumFwdX = 0;
  private lastFrustumFwdZ = -1;
  private readonly frustumSnap: CameraFrustum2D = {
    camX: 0,
    camZ: 0,
    fwdX: 0,
    fwdZ: -1,
    cosHalfFov: 0.72,
    backPad: 10,
  };
  private pendingJob: PendingScatterJob | null = null;
  private densityScale = 1.0; // 1.0 = hdos_ultra, 0.45 = hdos_high, 0.0 = classic_2007
  private activePlane: Plane = 0;
  private indoors = false;
  private isWebGpu = false;

  constructor(worldMap: WorldMapData) {
    this.worldMap = worldMap;

    this.foliageMat = createHdosPbrMaterial({
      label: 'Scatter_FoliageMat',
      baseColor: 0xffffff,
      roughness: 0.9,
      metallic: 0.0,
      vertexColors: true,
      doubleSided: true,
      flatShading: true,
      extraBits: [osrsInstanceTintBit],
    });
    this.pebbleMat = createHdosPbrMaterial({
      label: 'Scatter_PebbleMat',
      baseColor: 0xffffff,
      roughness: 0.88,
      metallic: 0.04,
      vertexColors: false,
      flatShading: true,
      extraBits: [osrsInstanceTintBit],
    });

    const makeLayer = (name: string, geo: Geometry3D, mat: Material3D, max: number): ScatterLayer => {
      // Default cull: 'off' on WebGL2 (avoids 16,100 per-slot CPU frustum checks/frame!);
      // upgraded to 'gpu' compute culling on WebGPU via setIsWebGpu(true)!
      const batch = new BatchedMesh3D({
        label: name,
        size: max,
        cull: 'off',
        visible: false,
        instanceData: { tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' } },
        parent: this.group,
      });
      // Pre-assign geometry & material once; slots enter RenderPassBit.OPAQUE ONLY while active (ZERO SHADOW pass!)
      for (let i = 0; i < max; i++) {
        batch.setGeometryAt(i, geo);
        batch.setMaterialAt(i, mat);
        batch.setPassesAt(i, 0);
        batch.items[i].receiveShadow = true;
        batch.setVisibleAt(i, false);
      }
      return {
        batch,
        geometry: geo,
        max,
        activeCount: 0,
        stageMatrices: new Float32Array(max * 16),
        stageTints: new Float32Array(max * 4),
        stageCount: 0,
      };
    };

    this.grassLayer = makeLayer('Scatter_GrassTufts', buildGrassTuftGeo(), this.foliageMat, MAX_GRASS);
    this.flowerLayer = makeLayer('Scatter_Wildflowers', buildFlowerGeo(), this.foliageMat, MAX_FLOWERS);
    this.pebbleLayer = makeLayer('Scatter_Pebbles', buildPebbleGeo(), this.pebbleMat, MAX_PEBBLES);
    this.fernLayer = makeLayer('Scatter_Ferns', buildFernGeo(), this.foliageMat, MAX_FERNS);
    this.reedLayer = makeLayer('Scatter_Reeds', buildReedsGeo(), this.foliageMat, MAX_REEDS);
    this.scrubLayer = makeLayer('Scatter_Scrub', buildScrubGeo(), this.foliageMat, MAX_SCRUB);
    this.shrubLayer = makeLayer('Scatter_LushShrubs', buildLushShrubGeo(), this.foliageMat, MAX_SHRUBS);

    this.motePhases = new Float32Array(this.moteCount);
    this.moteSizes = new Float32Array(this.moteCount);
    this.moteColors = new Uint32Array(this.moteCount);
    for (let i = 0; i < this.moteCount; i++) {
      this.motePhases[i] = hash2(i, 7, 811) * Math.PI * 2;
      // Subtle 0.045-0.075m sunlit golden specks (never oversized white snowballs!)
      this.moteSizes[i] = 0.045 + (i % 4) * 0.01;
      const hex = i % 3 === 0 ? 0xffe6a8 : i % 3 === 1 ? 0xffd978 : 0xfff0be;
      const alpha = 0.32 + (i % 3) * 0.04;
      this.moteColors[i] = packParticleColor(hex, alpha);
    }
    this.moteContainer = new ParticleContainer3D({
      label: 'Scatter_SunlitMotes',
      texture: getSoftParticleTexture(),
      capacity: this.moteCount,
      blendMode: 'normal',
      parent: this.group,
    });
  }

  public setIsWebGpu(isWebGpu: boolean): void {
    this.isWebGpu = isWebGpu;
    const mode = isWebGpu ? 'gpu' : 'off';
    this.grassLayer.batch.cull = mode;
    this.flowerLayer.batch.cull = mode;
    this.pebbleLayer.batch.cull = mode;
    this.fernLayer.batch.cull = mode;
    this.reedLayer.batch.cull = mode;
    this.scrubLayer.batch.cull = mode;
    this.shrubLayer.batch.cull = mode;
  }

  public setIndoors(indoors: boolean): void {
    this.indoors = indoors;
    if (indoors) {
      this.moteContainer.visible = false;
    }
  }

  public setDensityScale(scale: number): void {
    const clamped = Math.max(0, Math.min(1, scale));
    if (Math.abs(clamped - this.densityScale) < 0.01) return;
    this.densityScale = clamped;
    this.group.visible = clamped > 0 && this.activePlane === 0;
    this.lastCenterChunkX = -999; // force rebuild
  }

  public setActivePlane(plane: Plane): void {
    this.activePlane = plane;
    this.group.visible = this.densityScale > 0 && plane === 0;
  }

  private commitLayer(layer: ScatterLayer, newCount: number): void {
    const prev = layer.activeCount;
    const batch = layer.batch;
    if (newCount > 0) {
      const { data: matData, stride: matStride, offset: matOffset } = batch.matrices;
      const srcMat = layer.stageMatrices;
      if (matStride === 16 && matOffset === 0) {
        matData.set(srcMat.subarray(0, newCount * 16), 0);
      } else {
        for (let i = 0; i < newCount; i++) {
          const dstO = matOffset + i * matStride;
          const srcO = i * 16;
          for (let k = 0; k < 16; k++) matData[dstO + k] = srcMat[srcO + k];
        }
      }

      const { data: instData, stride: instStride, offset: instOffset, fields } = batch.instanceData;
      const srcTint = layer.stageTints;
      const tintOff = fields.tint;
      for (let i = 0; i < newCount; i++) {
        const dstO = instOffset + i * instStride + tintOff;
        const srcO = i * 4;
        instData[dstO] = srcTint[srcO];
        instData[dstO + 1] = srcTint[srcO + 1];
        instData[dstO + 2] = srcTint[srcO + 2];
        instData[dstO + 3] = srcTint[srcO + 3];
      }

      batch.matrices.update(0, newCount);
      batch.instanceData.update(0, newCount);
    }
    for (let i = prev; i < newCount; i++) {
      batch.setPassesAt(i, RenderPassBit.OPAQUE);
      batch.setVisibleAt(i, true);
    }
    for (let i = newCount; i < prev; i++) {
      batch.setPassesAt(i, 0);
      batch.setVisibleAt(i, false);
    }
    layer.activeCount = newCount;
    batch.visible = newCount > 0;
  }

  private pushSlot(
    layer: ScatterLayer,
    idx: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    brightness = 1.0,
    leanRad = 0
  ): void {
    _pos.set(x, y, z);
    _quat.setFromAxisAngle(_upAxis, rotY);
    if (leanRad !== 0) {
      _quatLean.setFromAxisAngle(_leanAxis, leanRad);
      _quat.multiply(_quatLean);
    }
    _scale.set(sx, sy, sz);
    _mat.compose(_pos, _quat, _scale);

    const m = _mat.elements;
    const mo = idx * 16;
    const sm = layer.stageMatrices;
    sm[mo] = m[0];
    sm[mo + 1] = m[1];
    sm[mo + 2] = m[2];
    sm[mo + 3] = m[3];
    sm[mo + 4] = m[4];
    sm[mo + 5] = m[5];
    sm[mo + 6] = m[6];
    sm[mo + 7] = m[7];
    sm[mo + 8] = m[8];
    sm[mo + 9] = m[9];
    sm[mo + 10] = m[10];
    sm[mo + 11] = m[11];
    sm[mo + 12] = m[12];
    sm[mo + 13] = m[13];
    sm[mo + 14] = m[14];
    sm[mo + 15] = m[15];

    hexToLinearTuple(hex, _linCol);
    const io = idx * 4;
    const st = layer.stageTints;
    st[io] = Math.min(1.5, _linCol[0] * brightness);
    st[io + 1] = Math.min(1.5, _linCol[1] * brightness);
    st[io + 2] = Math.min(1.5, _linCol[2] * brightness);
    st[io + 3] = 1;
  }

  private beginRebuildAroundChunk(
    ccx: number,
    ccz: number,
    focusX: number,
    focusZ: number,
    immediate: boolean,
    frustum?: CameraFrustum2D
  ): void {
    if (this.densityScale <= 0) {
      this.pendingJob = null;
      this.commitLayer(this.grassLayer, 0);
      this.commitLayer(this.flowerLayer, 0);
      this.commitLayer(this.pebbleLayer, 0);
      this.commitLayer(this.fernLayer, 0);
      this.commitLayer(this.reedLayer, 0);
      this.commitLayer(this.scrubLayer, 0);
      this.commitLayer(this.shrubLayer, 0);
      return;
    }

    const size = this.worldMap.size || WORLD_SIZE;
    const maxChunk = Math.ceil(size / SCATTER_CHUNK) - 1;
    const minCX = Math.max(0, ccx - ACTIVE_RADIUS_CHUNKS);
    const maxCX = Math.min(maxChunk, ccx + ACTIVE_RADIUS_CHUNKS);
    const minCZ = Math.max(0, ccz - ACTIVE_RADIUS_CHUNKS);
    const maxCZ = Math.min(maxChunk, ccz + ACTIVE_RADIUS_CHUNKS);

    this.grassLayer.stageCount = 0;
    this.flowerLayer.stageCount = 0;
    this.pebbleLayer.stageCount = 0;
    this.fernLayer.stageCount = 0;
    this.reedLayer.stageCount = 0;
    this.scrubLayer.stageCount = 0;
    this.shrubLayer.stageCount = 0;

    let snap: CameraFrustum2D | null = null;
    if (frustum) {
      this.frustumSnap.camX = frustum.camX;
      this.frustumSnap.camZ = frustum.camZ;
      this.frustumSnap.fwdX = frustum.fwdX;
      this.frustumSnap.fwdZ = frustum.fwdZ;
      this.frustumSnap.cosHalfFov = frustum.cosHalfFov;
      this.frustumSnap.backPad = frustum.backPad;
      snap = this.frustumSnap;
    }

    const chunks: Array<{ cx: number; cz: number; distSq: number }> = [];
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const z0 = cz * SCATTER_CHUNK;
      const chunkCz = (z0 + Math.min(size, z0 + SCATTER_CHUNK)) * 0.5;
      const cdz = chunkCz - focusZ;
      for (let cx = minCX; cx <= maxCX; cx++) {
        const x0 = cx * SCATTER_CHUNK;
        const chunkCx = (x0 + Math.min(size, x0 + SCATTER_CHUNK)) * 0.5;
        const cdx = chunkCx - focusX;
        const distSq = cdx * cdx + cdz * cdz;
        if (distSq > SCATTER_MAX_DIST_SQ) continue;
        if (snap && !isSphereInFrustum2D(snap, chunkCx, chunkCz, 14)) continue;
        chunks.push({ cx, cz, distSq });
      }
    }
    // Closest-first sort guarantees lush 100% density around player & extends gracefully to 82m!
    chunks.sort((a, b) => a.distSq - b.distSq);

    this.pendingJob = { chunks, chunkIdx: 0, focusX, focusZ, frustum: snap };
    this.stepRebuildJob(immediate ? Infinity : REBUILD_FRAME_BUDGET_MS);
  }

  private stepRebuildJob(budgetMs: number): void {
    const job = this.pendingJob;
    if (!job) return;

    const startMs = performance.now();
    let gCount = this.grassLayer.stageCount;
    let fCount = this.flowerLayer.stageCount;
    let pCount = this.pebbleLayer.stageCount;
    let fernCount = this.fernLayer.stageCount;
    let rCount = this.reedLayer.stageCount;
    let sCount = this.scrubLayer.stageCount;
    let shCount = this.shrubLayer.stageCount;

    const gLim = Math.floor(MAX_GRASS * this.densityScale);
    const fLim = Math.floor(MAX_FLOWERS * this.densityScale);
    const pLim = Math.floor(MAX_PEBBLES * this.densityScale);
    const fnLim = Math.floor(MAX_FERNS * this.densityScale);
    const rLim = Math.floor(MAX_REEDS * this.densityScale);
    const sLim = Math.floor(MAX_SCRUB * this.densityScale);
    const shLim = Math.floor(MAX_SHRUBS * this.densityScale);

    const underlays = this.worldMap.underlays;
    const overlays = this.worldMap.overlays;
    const bIds = this.worldMap.buildingIds;
    const cols = this.worldMap.collision;
    const bridgeTiles = this.worldMap.bridgeTiles;
    const mapSize = this.worldMap.size;

    const isWaterTile = (tx: number, tz: number): boolean => {
      if (tx < 0 || tz < 0 || tx >= mapSize || tz >= mapSize) return false;
      const i = tz * mapSize + tx;
      return (cols[i] & CollisionFlag.WATER) !== 0 || isWaterOverlay(overlays[i]);
    };

    const isNearWater = (tx: number, tz: number): boolean => {
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oz === 0) continue;
          if (isWaterTile(tx + ox, tz + oz)) return true;
        }
      }
      return false;
    };

    let chunksDoneThisStep = 0;
    while (job.chunkIdx < job.chunks.length) {
      const { cx, cz, distSq: chunkDistSq } = job.chunks[job.chunkIdx];
      const x0 = cx * SCATTER_CHUNK;
      const z0 = cz * SCATTER_CHUNK;
      const x1 = Math.min(mapSize, x0 + SCATTER_CHUNK);
      const z1 = Math.min(mapSize, z0 + SCATTER_CHUNK);
      // Smooth radial density LOD: 100% lush inside 44m, 62% mid-meadow (44..64m), 38% far-meadow (64..82m)!
      const farKeepProb =
        chunkDistSq <= SCATTER_MID_DIST_SQ ? 1.0 : chunkDistSq <= SCATTER_FAR_DIST_SQ ? 0.62 : 0.38;

      {
        for (let tz = z0; tz < z1; tz++) {
          for (let tx = x0; tx < x1; tx++) {
            if (farKeepProb < 1.0 && hash2(tx, tz, 991) > farKeepProb) continue;
            const idx = getTileIndex(0, tx, tz);
            if (bIds[idx] !== 0) continue; // Never grow grass inside buildings!
            if (bridgeTiles && bridgeTiles[idx] !== 0) continue; // Never grow foliage on 3D bridges!
            const colMask = cols[idx];
            // Never grow foliage/bushes inside water, unwalkable cliffs, or solid props (e.g. goblin_hut / fountains)!
            if (colMask & (CollisionFlag.WATER | CollisionFlag.UNWALKABLE | CollisionFlag.OBJECT_SOLID)) continue;

            const ov = overlays[idx];
            if (isWaterOverlay(ov)) continue;

            const uId = underlays[idx];
            if (uId === TileUnderlay.VOID_BLACK || uId === TileUnderlay.DUNGEON_STONE) continue;

            const r1 = hash2(tx, tz, 17);
            const r2 = hash2(tx, tz, 43);
            const r3 = hash2(tx, tz, 79);

            // Subtle pebbles along rustic dirt paths only (keep cobblestone town plazas & bridges razor-clean!)
            if (ov === TileOverlay.DIRT_PATH) {
              if (r1 < 0.22 && pCount < pLim && !isNearWater(tx, tz)) {
                const wx = tx + 0.15 + r2 * 0.7;
                const wz = tz + 0.15 + r3 * 0.7;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r2 * 6.28,
                  0.65 + r3 * 0.6,
                  0.55 + r1 * 0.5,
                  0.65 + r2 * 0.6,
                  '#968468',
                  0.85 + r1 * 0.5
                );
              }
              continue;
            }
            if (ov !== TileOverlay.NONE) continue;

            // Strict >=0.65m water-edge setback: NEVER spawn grass/flowers/ferns/shrubs in or overhanging water!
            const wN = isWaterTile(tx, tz - 1);
            const wS = isWaterTile(tx, tz + 1);
            const wW = isWaterTile(tx - 1, tz);
            const wE = isWaterTile(tx + 1, tz);
            const adjWaterCardinals = (wN ? 1 : 0) + (wS ? 1 : 0) + (wW ? 1 : 0) + (wE ? 1 : 0);
            const touchesWaterAny = adjWaterCardinals > 0 || isNearWater(tx, tz);

            // Cattail reeds strictly on dry mud/grass embankments bordering water (set back 0.32..0.62m inland!),
            // skipping Tutorial Survival Pond fishing shore (732..738, 982..985) so zero stalks ever poke into Small Fishing Net!
            const inTutorialFishingShore = tx >= 732 && tx <= 738 && tz >= 982 && tz <= 985;
            if (!inTutorialFishingShore && adjWaterCardinals === 1 && r1 < 0.38 && rCount < rLim) {
              const rx = wW ? 0.34 + r2 * 0.28 : wE ? 0.38 + r2 * 0.28 : 0.2 + r2 * 0.6;
              const rz = wN ? 0.34 + r3 * 0.28 : wS ? 0.38 + r3 * 0.28 : 0.2 + r3 * 0.6;
              const wx = tx + rx;
              const wz = tz + rz;
              const wy = getTileHeight(this.worldMap, 0, wx, wz);
              if (wy >= -0.06) {
                const hex = uId === TileUnderlay.SWAMP_MUD || uId === TileUnderlay.SWAMP_MOSS ? '#50723A' : '#5E923A';
                this.pushSlot(
                  this.reedLayer,
                  rCount++,
                  wx,
                  wy - 0.02,
                  wz,
                  r2 * 6.28,
                  0.88 + r3 * 0.36,
                  0.85 + r1 * 0.38,
                  0.88 + r3 * 0.36,
                  hex
                );
              }
            }

            // Never grow lawn grass/wildflowers/ferns/shrubs on shoreline tiles touching water (>= 0.65m dry setback!)
            if (touchesWaterAny) continue;

            // Grasslands: dense HDOS grass tufts + wildflowers + lush shrubs + woodland/tropical ferns!
            const isSnow = uId === TileUnderlay.SNOW || uId === TileUnderlay.ICE_GROUND;
            const isMorytania = uId === TileUnderlay.MORYTANIA_TURF;
            const isJungleFloor = uId === TileUnderlay.JUNGLE_FLOOR;
            const isGrass =
              uId === TileUnderlay.GRASS_LUMBRIDGE ||
              uId === TileUnderlay.GRASS_MEADOW ||
              uId === TileUnderlay.GRASS_FOREST ||
              uId === TileUnderlay.DARK_GRASS ||
              uId === TileUnderlay.ELVEN_GRASS ||
              uId === TileUnderlay.JUNGLE_GRASS ||
              isJungleFloor;

            if (isSnow) {
              // Crisp arctic snowdrift pebbles & frost shards (zero green grass!)
              if (r1 < 0.16 && pCount < pLim) {
                const wx = tx + 0.18 + r2 * 0.64;
                const wz = tz + 0.18 + r3 * 0.64;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r3 * 6.28,
                  0.75 + r1 * 0.85,
                  0.6 + r2 * 0.5,
                  0.75 + r3 * 0.8,
                  '#BFD6EA',
                  0.9 + r2 * 0.18
                );
              }
            } else if (isMorytania) {
              // Haunted Morytania dead twisted bog scrub & slate scree
              if (r1 < 0.24 && pCount < pLim) {
                const wx = tx + 0.16 + r2 * 0.68;
                const wz = tz + 0.16 + r3 * 0.68;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r1 * 6.28,
                  0.75 + r2 * 0.8,
                  0.55 + r3 * 0.5,
                  0.75 + r1 * 0.8,
                  '#4D4A58',
                  0.85 + r3 * 0.3
                );
              }
              if (r2 > 0.87 && sCount < sLim) {
                const wx = tx + 0.2 + r1 * 0.6;
                const wz = tz + 0.2 + r3 * 0.6;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.scrubLayer,
                  sCount++,
                  wx,
                  wy,
                  wz,
                  r2 * 6.28,
                  0.95,
                  0.9 + r1 * 0.5,
                  0.95,
                  '#3E3B46'
                );
              }
            } else if (isGrass) {
              const isJungle = uId === TileUnderlay.JUNGLE_GRASS || isJungleFloor;
              const grassPatch = clusterNoise(tx, tz, 8.5, 419);
              const flowerPatch = clusterNoise(tx, tz, 11.0, 541);
              const fernPatch = clusterNoise(tx, tz, 9.0, 673);

              // Varied organic grass drifts (0.60x..1.45x height, multi-shade green/gold/moss tints, clustered density!)
              const grassThresh = isJungle ? 0.78 : 0.42 + grassPatch * 0.44;
              if (r1 < grassThresh && gCount < gLim) {
                const baseHex =
                  uId === TileUnderlay.GRASS_LUMBRIDGE || uId === TileUnderlay.GRASS_MEADOW
                    ? MEADOW_GRASS_TINTS[Math.floor((grassPatch * 3.2 + r3 * 2.8) % MEADOW_GRASS_TINTS.length)]
                    : (UNDERLAY_COLORS[uId as keyof typeof UNDERLAY_COLORS] ?? '#688329');
                const clusters = grassPatch > 0.58 && r1 < 0.44 ? 2 : 1;
                for (let k = 0; k < clusters && gCount < gLim; k++) {
                  const jx = hash2(tx * 3 + k, tz, 131);
                  const jz = hash2(tx, tz * 3 + k, 157);
                  const jh = hash2(tx * 5 + k, tz * 7, 193);
                  const wx = tx + 0.14 + jx * 0.72;
                  const wz = tz + 0.14 + jz * 0.72;
                  const wy = getTileHeight(this.worldMap, 0, wx, wz);
                  const scXZ = (isJungle ? 0.95 : 0.75) + jz * 0.58;
                  const scY = (isJungle ? 0.9 : 0.6) + jh * 0.85; // 0.60x..1.45x organic height range!
                  this.pushSlot(
                    this.grassLayer,
                    gCount++,
                    wx,
                    wy - 0.02,
                    wz,
                    jx * 6.28,
                    scXZ,
                    scY,
                    scXZ,
                    baseHex,
                    0.86 + grassPatch * 0.24 + jx * 0.16,
                    (jz - 0.5) * 0.34 // +/- 10 deg natural meadow grass lean!
                  );
                }
              }

              // Organic clustered wildflower drifts (NOT uniform salt-and-pepper noise!)
              if (flowerPatch > 0.56 && fCount < fLim && uId !== TileUnderlay.DARK_GRASS) {
                const flowerChance = (flowerPatch - 0.54) * 1.45;
                if (r2 < flowerChance) {
                  const driftColorIdx = Math.floor(clusterNoise(tx, tz, 14.0, 887) * FLOWER_PALETTE.length);
                  const count = flowerPatch > 0.72 && r3 > 0.5 ? 2 : 1;
                  for (let fk = 0; fk < count && fCount < fLim; fk++) {
                    const jx = hash2(tx + fk * 11, tz, 317);
                    const jz = hash2(tx, tz + fk * 13, 353);
                    const wx = tx + 0.16 + jx * 0.68;
                    const wz = tz + 0.16 + jz * 0.68;
                    const wy = getTileHeight(this.worldMap, 0, wx, wz);
                    // Harmonious 2-color meadow drifts (e.g. daisies + buttercups, or lavender + sky blue)
                    const fHex = FLOWER_PALETTE[(driftColorIdx + (fk === 1 && r1 > 0.4 ? 1 : 0)) % FLOWER_PALETTE.length];
                    const sc = (isJungle ? 0.98 : 0.78) + jx * 0.54;
                    this.pushSlot(this.flowerLayer, fCount++, wx, wy, wz, jz * 6.28, sc, sc, sc, fHex);
                  }
                }
              }

              // Low leafy HDOS shrub domes clustered along woodland margins
              const r4 = hash2(tx, tz, 211);
              if (r4 < (isJungle ? 0.11 : 0.04 + fernPatch * 0.07) && shCount < shLim) {
                const wx = tx + 0.22 + r2 * 0.56;
                const wz = tz + 0.22 + r1 * 0.56;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                const shrubPalette = isJungle
                  ? ['#296E24', '#337E2A', '#3E8A2E']
                  : ['#3B7628', '#4C882E', '#589234', '#346824', '#5A7F2E'];
                const sHex = shrubPalette[Math.floor(r3 * shrubPalette.length) % shrubPalette.length];
                const scXZ = 0.74 + r2 * 0.52;
                const scY = 0.68 + r1 * 0.44;
                this.pushSlot(
                  this.shrubLayer,
                  shCount++,
                  wx,
                  wy - 0.02,
                  wz,
                  r3 * 6.28,
                  scXZ,
                  scY,
                  scXZ,
                  sHex,
                  0.88 + r1 * 0.24
                );
              }

              // Graceful arched ferns clustered in shady woodland pockets & tropical jungles
              if (
                (isJungle || uId === TileUnderlay.GRASS_FOREST || uId === TileUnderlay.GRASS_LUMBRIDGE) &&
                fernPatch > 0.58 &&
                r3 > (isJungle ? 0.65 : 0.78) &&
                fernCount < fnLim
              ) {
                const wx = tx + 0.2 + r2 * 0.6;
                const wz = tz + 0.2 + r1 * 0.6;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                const sc = (isJungle ? 0.95 : 0.75) + r2 * 0.55;
                this.pushSlot(
                  this.fernLayer,
                  fernCount++,
                  wx,
                  wy - 0.02,
                  wz,
                  r3 * 6.28,
                  sc,
                  sc,
                  sc,
                  isJungle ? '#2F7A26' : '#447B2B',
                  0.86 + r1 * 0.28
                );
              }
            } else if (uId === TileUnderlay.SAND_DESERT) {
              // Rich windswept desert pebbles (0.32) & dry desert scrub twigs (0.10)
              if (r1 < 0.32 && pCount < pLim) {
                const wx = tx + 0.16 + r2 * 0.68;
                const wz = tz + 0.16 + r3 * 0.68;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r3 * 6.28,
                  0.8 + r1 * 0.9,
                  0.6 + r2 * 0.5,
                  0.8 + r3 * 0.8,
                  '#C4A368',
                  0.85 + r2 * 0.3
                );
              }
              if (r2 > 0.958 && sCount < sLim) {
                const wx = tx + 0.22 + r1 * 0.56;
                const wz = tz + 0.22 + r3 * 0.56;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.scrubLayer,
                  sCount++,
                  wx,
                  wy,
                  wz,
                  r1 * 6.28,
                  0.8 + r2 * 0.35,
                  0.72 + r3 * 0.32,
                  0.8 + r2 * 0.35,
                  '#C8B682',
                  1.06 + r3 * 0.12
                );
              }
            } else if (uId === TileUnderlay.WILDERNESS_ASH || uId === TileUnderlay.VOLCANO_ROCK) {
              // Charred volcanic scree & twisted dead twigs in Wilderness / Karamja Volcano
              if (r1 < 0.36 && pCount < pLim) {
                const wx = tx + 0.14 + r2 * 0.72;
                const wz = tz + 0.14 + r3 * 0.72;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r1 * 6.28,
                  0.85 + r2 * 0.9,
                  0.65 + r3 * 0.55,
                  0.85 + r1 * 0.9,
                  uId === TileUnderlay.VOLCANO_ROCK ? '#2E2826' : '#4E4A45',
                  0.82 + r3 * 0.35
                );
              }
              if (r2 > 0.88 && sCount < sLim) {
                const wx = tx + 0.2 + r1 * 0.6;
                const wz = tz + 0.2 + r3 * 0.6;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                this.pushSlot(
                  this.scrubLayer,
                  sCount++,
                  wx,
                  wy,
                  wz,
                  r2 * 6.28,
                  0.95,
                  0.85 + r1 * 0.5,
                  0.95,
                  '#3A322C'
                );
              }
            } else {
              // Dirt, Farm Soil, Swamp, Mountain scree
              if (r1 < 0.28 && pCount < pLim) {
                const wx = tx + 0.15 + r2 * 0.7;
                const wz = tz + 0.15 + r3 * 0.7;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                const pebHex =
                  uId === TileUnderlay.SWAMP_MUD
                    ? '#545E42'
                    : uId === TileUnderlay.SOIL_FARM
                      ? '#785B3A'
                      : '#6A655C';
                this.pushSlot(
                  this.pebbleLayer,
                  pCount++,
                  wx,
                  wy,
                  wz,
                  r1 * 6.28,
                  0.7 + r2 * 0.8,
                  0.6 + r3 * 0.5,
                  0.7 + r1 * 0.8,
                  pebHex,
                  0.8 + r3 * 0.4
                );
              }
              if (r2 > 0.9 && sCount < sLim) {
                const wx = tx + 0.2 + r1 * 0.6;
                const wz = tz + 0.2 + r3 * 0.6;
                const wy = getTileHeight(this.worldMap, 0, wx, wz);
                const scrubHex =
                  uId === TileUnderlay.DIRT_EARTH || uId === TileUnderlay.SOIL_FARM ? '#B89B50' : '#4B453E';
                this.pushSlot(
                  this.scrubLayer,
                  sCount++,
                  wx,
                  wy,
                  wz,
                  r2 * 6.28,
                  0.9,
                  0.8 + r1 * 0.5,
                  0.9,
                  scrubHex
                );
              }
            }
          }
        }
      }

      chunksDoneThisStep++;
      job.chunkIdx++;
      if (budgetMs < Infinity && chunksDoneThisStep >= 3 && performance.now() - startMs >= budgetMs) {
        break;
      }
    }

    this.grassLayer.stageCount = gCount;
    this.flowerLayer.stageCount = fCount;
    this.pebbleLayer.stageCount = pCount;
    this.fernLayer.stageCount = fernCount;
    this.reedLayer.stageCount = rCount;
    this.scrubLayer.stageCount = sCount;
    this.shrubLayer.stageCount = shCount;

    if (job.chunkIdx >= job.chunks.length) {
      this.pendingJob = null;
      this.commitLayer(this.grassLayer, gCount);
      this.commitLayer(this.flowerLayer, fCount);
      this.commitLayer(this.pebbleLayer, pCount);
      this.commitLayer(this.fernLayer, fernCount);
      this.commitLayer(this.reedLayer, rCount);
      this.commitLayer(this.scrubLayer, sCount);
      this.commitLayer(this.shrubLayer, shCount);
    }
  }

  public update(
    elapsedSec: number,
    focusX: number,
    focusZ: number,
    immediate = false,
    frustum?: CameraFrustum2D
  ): void {
    if (this.densityScale <= 0 || this.activePlane > 0) return;

    const ccx = Math.floor(focusX / SCATTER_CHUNK);
    const ccz = Math.floor(focusZ / SCATTER_CHUNK);
    const turnedCamera = frustum
      ? frustum.fwdX * this.lastFrustumFwdX + frustum.fwdZ * this.lastFrustumFwdZ < 0.9
      : false;
    if (ccx !== this.lastCenterChunkX || ccz !== this.lastCenterChunkZ || turnedCamera || immediate) {
      this.lastCenterChunkX = ccx;
      this.lastCenterChunkZ = ccz;
      if (frustum) {
        this.lastFrustumFwdX = frustum.fwdX;
        this.lastFrustumFwdZ = frustum.fwdZ;
      }
      const isInitialPop = this.grassLayer.activeCount === 0 && this.pebbleLayer.activeCount === 0;
      this.beginRebuildAroundChunk(ccx, ccz, focusX, focusZ, immediate || isInitialPop, frustum);
    } else if (this.pendingJob) {
      this.stepRebuildJob(immediate ? Infinity : REBUILD_FRAME_BUDGET_MS);
    }

    // Hide sunlit golden motes completely indoors OR underground / in Wilderness / Volcano / Snow / Morytania!
    const mapSize = this.worldMap.size || WORLD_SIZE;
    const ftx = Math.max(0, Math.min(mapSize - 1, Math.floor(focusX)));
    const ftz = Math.max(0, Math.min(mapSize - 1, Math.floor(focusZ)));
    const focusTileIdx = getTileIndex(0, ftx, ftz);
    const focusUnderlay = this.worldMap.underlays[focusTileIdx];
    const inBuilding = this.indoors || this.worldMap.buildingIds[focusTileIdx] !== 0;
    const allowMotes =
      !inBuilding &&
      focusUnderlay !== TileUnderlay.DUNGEON_STONE &&
      focusUnderlay !== TileUnderlay.VOID_BLACK &&
      focusUnderlay !== TileUnderlay.WILDERNESS_ASH &&
      focusUnderlay !== TileUnderlay.VOLCANO_ROCK &&
      focusUnderlay !== TileUnderlay.SNOW &&
      focusUnderlay !== TileUnderlay.ICE_GROUND &&
      focusUnderlay !== TileUnderlay.MORYTANIA_TURF;
    this.moteContainer.visible = allowMotes;
    if (!allowMotes) return;

    // Gentle sunlit meadow pollen & golden fireflies drifting outdoors (never drifting through castle/house walls!)
    const bIds = this.worldMap.buildingIds;
    const baseY = getTileHeight(this.worldMap, 0, focusX, focusZ);
    for (let i = 0; i < this.moteCount; i++) {
      const ph = this.motePhases[i];
      const rad = 4.5 + (i % 14) * 1.9;
      const a = ph + elapsedSec * (0.11 + (i % 5) * 0.028);
      const mx = focusX + Math.cos(a) * rad + Math.sin(elapsedSec * 1.3 + ph) * 0.65;
      const mz = focusZ + Math.sin(a) * rad + Math.cos(elapsedSec * 1.05 + ph) * 0.65;
      const mtx = Math.max(0, Math.min(mapSize - 1, Math.floor(mx)));
      const mtz = Math.max(0, Math.min(mapSize - 1, Math.floor(mz)));
      // Collapse any mote whose position wanders over a building footprint so zero motes drift indoors!
      const sz = bIds[getTileIndex(0, mtx, mtz)] !== 0 ? 0 : this.moteSizes[i];
      const my = baseY + 0.65 + (i % 7) * 0.32 + Math.sin(elapsedSec * 2.2 + ph * 3) * 0.35;
      this.moteContainer.writePacked(i, mx, my, mz, sz, 0, this.moteColors[i]);
    }
    this.moteContainer.upload();
    void this.isWebGpu;
  }

  public dispose(): void {
    const layers = [
      this.grassLayer,
      this.flowerLayer,
      this.pebbleLayer,
      this.fernLayer,
      this.reedLayer,
      this.scrubLayer,
      this.shrubLayer,
    ];
    for (let i = 0; i < layers.length; i++) {
      layers[i].batch.destroy();
      layers[i].geometry.destroy(true);
    }
    this.foliageMat.destroy();
    this.pebbleMat.destroy();
    this.moteContainer.destroy();
    this.group.destroy({ children: true });
  }
}
