// Dedicated Web Worker #2: Off-Main-Thread 64x64 Terrain Chunk Triangulation & Water Surface Builder
// Zero @pixi/3d / DOM / worldBuilder imports! Operates strictly on compact 68x68 tile neighborhood slices
// (computing exact corner water elevations + 1-ring dry shoreline propagation OFF the main thread!)
// and returns raw Float32Array geometry buffers ZERO-COPY via Transferable ArrayBuffers!

import {
  CollisionFlag,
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
} from '../../../shared/types.js';
import type { TextureBakeId } from './textureBaker.worker.js';

export const TERRAIN_SLICE_PAD = 2;
const DEFAULT_WATER_SURFACE_Y = -0.18;

export interface TerrainChunkJob {
  jobId: number;
  key: string;
  plane: Plane;
  cx: number;
  cz: number;
  worldSize: number;
  minX: number;
  minZ: number;
  spanX: number;
  spanZ: number;
  tileW: number;
  tileH: number;
  vertW: number;
  vertH: number;
  underlays: Uint8Array;
  overlays: Uint8Array;
  overlayShapes: Uint8Array;
  overlayRotations: Uint8Array;
  collision: Uint16Array;
  buildingIds: Uint16Array;
  tileRealmId: Int16Array;
  heights: Float32Array;
  /** Per-tile canonical water surface height slice (tileW x tileH, bridges pre-resolved) for plane 0 */
  waterHeights?: Float32Array;
  bridgeTiles?: Uint8Array;
  /** 0 = normal, 1 = swamp, 2 = sewer/dungeon (computed for water/shoreline tiles only) */
  waterTone?: Uint8Array;
}

export interface BuiltTerrainBucket {
  texId: TextureBakeId;
  realmId: number;
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
}

export interface BuiltWaterBucket {
  realmId: number;
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
}

export interface TerrainChunkResult {
  jobId: number;
  key: string;
  plane: Plane;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  terrainBuckets: BuiltTerrainBucket[];
  waterBuckets: BuiltWaterBucket[];
}

type Vec2 = readonly [number, number];

interface TerrainBucketBuilder {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
}

function srgbToLin(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToLin(hex: string): [number, number, number] {
  const cleaned = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const n = Number.parseInt(cleaned, 16) & 0xffffff;
  return [
    srgbToLin(((n >> 16) & 0xff) / 255),
    srgbToLin(((n >> 8) & 0xff) / 255),
    srgbToLin((n & 0xff) / 255),
  ];
}

const UNDERLAY_LINEAR = new Map<number, [number, number, number]>();
for (const [k, hex] of Object.entries(UNDERLAY_COLORS)) {
  const id = Number(k);
  const resolvedHex = id === TileUnderlay.SWAMP_MUD ? '#29694D' : hex;
  UNDERLAY_LINEAR.set(id, hexToLin(resolvedHex));
}

const OVERLAY_LINEAR = new Map<number, [number, number, number]>();
for (const [k, hex] of Object.entries(OVERLAY_COLORS)) {
  OVERLAY_LINEAR.set(Number(k), hexToLin(hex));
}

const DEFAULT_UNDERLAY_LIN: [number, number, number] = hexToLin('#688329');
const DEFAULT_WATER_LIN: [number, number, number] = hexToLin('#5E8EC2');
const SWAMP_WATER_LIN: [number, number, number] = hexToLin('#20483B');
const SEWER_WATER_LIN: [number, number, number] = hexToLin('#264A39');
const RIVERBED_LIN: [number, number, number] = hexToLin('#A49576');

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

function overlayToHdosTex(ov: TileOverlayId): { texId: TextureBakeId; uvScale: number; whiteTint: boolean } {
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

export function buildTerrainChunkSlice(job: TerrainChunkJob): TerrainChunkResult {
  const {
    jobId,
    key,
    plane,
    cx,
    cz,
    worldSize,
    minX,
    minZ,
    spanX,
    spanZ,
    tileW,
    vertW,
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
  } = job;

  const pad = TERRAIN_SLICE_PAD;
  const maxX = minX + spanX;
  const maxZ = minZ + spanZ;
  const planeOffsetY = plane * FLOOR_HEIGHT;

  const tileIdx = (tx: number, tz: number): number => (tz - minZ + pad) * tileW + (tx - minX + pad);

  const isWaterTileAt = (tx: number, tz: number): boolean => {
    if (tx < 0 || tz < 0 || tx >= worldSize || tz >= worldSize) return true;
    const si = tileIdx(tx, tz);
    if (bridgeTiles && bridgeTiles[si] !== 0) return true;
    return (collision[si] & CollisionFlag.WATER) !== 0 || isWaterOverlay(overlays[si]);
  };

  // Compute exact per-vertex water surface elevations OFF the main thread (bit-identical to full-world pass!)
  // Pass 1 computes shared corner averages across [minX-1..maxX+1] x [minZ-1..maxZ+1] using pad=2 tile neighbors;
  // Pass 2 propagates local basin elevation 1 ring outward onto dry shoreline corners for [minX..maxX] x [minZ..maxZ].
  let waterVertexY: Float32Array | undefined;
  if (plane === 0 && waterHeights) {
    const pVertW = spanX + 3;
    const pVertH = spanZ + 3;
    const padWaterY = new Float32Array(pVertW * pVertH);
    padWaterY.fill(DEFAULT_WATER_SURFACE_Y);
    const padWaterMask = new Uint8Array(pVertW * pVertH);

    for (let plz = 0; plz < pVertH; plz++) {
      const vz = minZ - 1 + plz;
      if (vz < 0 || vz > worldSize) continue;
      const pRow = plz * pVertW;
      for (let plx = 0; plx < pVertW; plx++) {
        const vx = minX - 1 + plx;
        if (vx < 0 || vx > worldSize) continue;
        let sum = 0;
        let cnt = 0;
        let hasOcean = false;
        for (let oz = -1; oz <= 0; oz++) {
          const tz = vz + oz;
          for (let ox = -1; ox <= 0; ox++) {
            const tx = vx + ox;
            if (tx < 0 || tz < 0 || tx >= worldSize || tz >= worldSize) {
              hasOcean = true;
              cnt++;
              sum += DEFAULT_WATER_SURFACE_Y;
              continue;
            }
            if (!isWaterTileAt(tx, tz)) continue;
            const ti = tileIdx(tx, tz);
            if (overlays[ti] === TileOverlay.WATER_OCEAN) hasOcean = true;
            sum += waterHeights[ti];
            cnt++;
          }
        }
        if (cnt === 0) continue;
        const pvi = pRow + plx;
        padWaterMask[pvi] = 1;
        padWaterY[pvi] = hasOcean ? DEFAULT_WATER_SURFACE_Y : sum / cnt;
      }
    }

    waterVertexY = new Float32Array(vertW * job.vertH);
    waterVertexY.fill(DEFAULT_WATER_SURFACE_Y);
    for (let lz = 0; lz <= spanZ; lz++) {
      const dstRow = lz * vertW;
      const plz = lz + 1;
      for (let lx = 0; lx <= spanX; lx++) {
        const plx = lx + 1;
        const pvi = plz * pVertW + plx;
        if (padWaterMask[pvi]) {
          waterVertexY[dstRow + lx] = padWaterY[pvi];
          continue;
        }
        let sum = 0;
        let cnt = 0;
        for (let oz = -1; oz <= 1; oz++) {
          const nr = (plz + oz) * pVertW;
          for (let ox = -1; ox <= 1; ox++) {
            const ni = nr + (plx + ox);
            if (padWaterMask[ni]) {
              sum += padWaterY[ni];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          waterVertexY[dstRow + lx] = sum / cnt;
        }
      }
    }
  }

  const sampleHeight = (wx: number, wz: number): number => {
    const lx = Math.max(0, Math.min(spanX - 0.0001, wx - minX));
    const lz = Math.max(0, Math.min(spanZ - 0.0001, wz - minZ));
    const x0 = Math.floor(lx);
    const z0 = Math.floor(lz);
    const fx = lx - x0;
    const fz = lz - z0;
    const r0 = z0 * vertW + x0;
    const r1 = (z0 + 1) * vertW + x0;
    const h00 = heights[r0];
    const h10 = heights[r0 + 1];
    const h01 = heights[r1];
    const h11 = heights[r1 + 1];
    const top = h00 + (h10 - h00) * fx;
    const bot = h01 + (h11 - h01) * fx;
    return top + (bot - top) * fz + planeOffsetY;
  };

  const sampleWaterY = (wx: number, wz: number): number => {
    if (!waterVertexY) return DEFAULT_WATER_SURFACE_Y;
    const lx = Math.max(0, Math.min(spanX - 0.0001, wx - minX));
    const lz = Math.max(0, Math.min(spanZ - 0.0001, wz - minZ));
    const x0 = Math.floor(lx);
    const z0 = Math.floor(lz);
    const fx = lx - x0;
    const fz = lz - z0;
    const r0 = z0 * vertW + x0;
    const r1 = (z0 + 1) * vertW + x0;
    const y00 = waterVertexY[r0];
    const y10 = waterVertexY[r0 + 1];
    const y01 = waterVertexY[r1];
    const y11 = waterVertexY[r1 + 1];
    const top = y00 + (y10 - y00) * fx;
    const bot = y01 + (y11 - y01) * fx;
    return top + (bot - top) * fz;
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
    if (tx < 0 || tz < 0 || tx >= worldSize || tz >= worldSize) return false;
    const si = tileIdx(tx, tz);
    if (buildingIds[si] !== 0) return true;
    if (bridgeTiles && bridgeTiles[si] !== 0) return true;
    const o = overlays[si];
    return o !== TileOverlay.NONE && !isWaterOverlay(o);
  };

  const cornerStride = spanX + 1;
  const cornerRGB = new Float32Array((spanX + 1) * (spanZ + 1) * 3);
  const tmpRGB: [number, number, number] = [0, 0, 0];

  if (plane === 0) {
    for (let lz = 0; lz <= spanZ; lz++) {
      const vz = minZ + lz;
      for (let lx = 0; lx <= spanX; lx++) {
        const vx = minX + lx;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumW = 0;
        for (let dz = -2; dz <= 1; dz++) {
          const tz = Math.max(0, Math.min(worldSize - 1, vz + dz));
          const wz = dz === -1 || dz === 0 ? 2 : 1;
          for (let dx = -2; dx <= 1; dx++) {
            const tx = Math.max(0, Math.min(worldSize - 1, vx + dx));
            const si = tileIdx(tx, tz);
            if ((collision[si] & CollisionFlag.WATER) !== 0 || isWaterOverlay(overlays[si])) continue;
            const wx = dx === -1 || dx === 0 ? 2 : 1;
            const w = wx * wz;
            const col = UNDERLAY_LINEAR.get(underlays[si] as TileUnderlayId) ?? DEFAULT_UNDERLAY_LIN;
            sumR += col[0] * w;
            sumG += col[1] * w;
            sumB += col[2] * w;
            sumW += w;
          }
        }
        const o = (lz * cornerStride + lx) * 3;
        if (sumW <= 0) {
          cornerRGB[o] = RIVERBED_LIN[0];
          cornerRGB[o + 1] = RIVERBED_LIN[1];
          cornerRGB[o + 2] = RIVERBED_LIN[2];
        } else {
          const jitter = 1 + tileJitter(vx, vz) * 0.036;
          cornerRGB[o] = Math.min(1, (sumR / sumW) * jitter);
          cornerRGB[o + 1] = Math.min(1, (sumG / sumW) * jitter);
          cornerRGB[o + 2] = Math.min(1, (sumB / sumW) * jitter);
        }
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

  const sampleBedHeight = (wx: number, wz: number): number => {
    const baseH = sampleHeight(wx, wz);
    const wy = sampleWaterY(wx, wz);
    const vx = Math.round(wx);
    const vz = Math.round(wz);
    const shore = isDryCorner(vx, vz);
    if (shore <= 0.01) return Math.min(baseH, wy - 0.64);
    if (shore < 0.5) return Math.min(baseH, wy - 0.28);
    return baseH > wy - 0.04 ? wy - 0.17 : baseH;
  };

  const buckets = new Map<string, { texId: TextureBakeId; realmId: number; data: TerrainBucketBuilder }>();
  const getBucket = (texId: TextureBakeId, realmId: number): TerrainBucketBuilder => {
    const bk = `${realmId}:${texId}`;
    let entry = buckets.get(bk);
    if (!entry) {
      entry = { texId, realmId, data: { pos: [], norm: [], uv: [], col: [] } };
      buckets.set(bk, entry);
    }
    return entry.data;
  };

  const waterBuckets = new Map<number, TerrainBucketBuilder>();
  const getWaterBucket = (realmId: number): TerrainBucketBuilder => {
    let wb = waterBuckets.get(realmId);
    if (!wb) {
      wb = { pos: [], norm: [], uv: [], col: [] };
      waterBuckets.set(realmId, wb);
    }
    return wb;
  };

  const pushTerrainTri = (
    tx: number,
    tz: number,
    si: number,
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    texId: TextureBakeId,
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
    const ay = isRiverbed ? sampleBedHeight(ax, az) : sampleHeight(ax, az);
    const bx = tx + b[0];
    const bz = tz + b[1];
    const by = isRiverbed ? sampleBedHeight(bx, bz) : sampleHeight(bx, bz);
    const cxp = tx + c[0];
    const czp = tz + c[1];
    const cyp = isRiverbed ? sampleBedHeight(cxp, czp) : sampleHeight(cxp, czp);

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

    const tileRealm = tileRealmId[si];
    const bkt = getBucket(texId, tileRealm);
    bkt.pos.push(ax, ay, az, bx, by, bz, cxp, cyp, czp);
    bkt.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    bkt.uv.push(ax * uvScale, az * uvScale, bx * uvScale, bz * uvScale, cxp * uvScale, czp * uvScale);

    for (let k = 0; k < 3; k++) {
      const vxW = k === 0 ? ax : k === 1 ? bx : cxp;
      const vzW = k === 0 ? az : k === 1 ? bz : czp;
      if (isRiverbed) {
        const dMod = 0.84 + tileJitter(Math.round(vxW), Math.round(vzW)) * 0.08;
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
        sampleLocalUnderlay(vxW, vzW, tmpRGB);
        bkt.col.push(tmpRGB[0], tmpRGB[1], tmpRGB[2], 1);
      }
    }
  };

  // Smooth 4x4 Gaussian-weighted per-corner water color + murkiness sampler (strictly inside pad=2 -> zero chunk seams!).
  // Eliminates jagged 1-tile stair-stepped WATER_RIVER <-> WATER_OCEAN <-> SWAMP_WATER jumps at river estuaries!
  const waterCornerCache = new Float32Array((spanX + 1) * (spanZ + 1) * 4);
  const waterCornerReady = new Uint8Array((spanX + 1) * (spanZ + 1));
  const cNW: [number, number, number, number] = [0, 0, 0, 0];
  const cNE: [number, number, number, number] = [0, 0, 0, 0];
  const cSW: [number, number, number, number] = [0, 0, 0, 0];
  const cSE: [number, number, number, number] = [0, 0, 0, 0];

  const sampleWaterCorner = (
    vx: number,
    vz: number,
    fbCol: readonly [number, number, number],
    fbMurky: number,
    out: [number, number, number, number]
  ) => {
    const lx = vx - minX;
    const lz = vz - minZ;
    const cIdx = lz * cornerStride + lx;
    const o4 = cIdx * 4;
    if (waterCornerReady[cIdx] !== 0) {
      out[0] = waterCornerCache[o4];
      out[1] = waterCornerCache[o4 + 1];
      out[2] = waterCornerCache[o4 + 2];
      out[3] = waterCornerCache[o4 + 3];
      return;
    }

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let mSum = 0;
    let wSum = 0;

    for (let dz = -2; dz <= 1; dz++) {
      const tz = vz + dz;
      const wz = dz === -1 || dz === 0 ? 2 : 1;
      for (let dx = -2; dx <= 1; dx++) {
        const tx = vx + dx;
        const wx = dx === -1 || dx === 0 ? 2 : 1;
        const w = wx * wz;
        if (tx < 0 || tz < 0 || tx >= worldSize || tz >= worldSize) {
          const oceanCol = OVERLAY_LINEAR.get(TileOverlay.WATER_OCEAN) ?? DEFAULT_WATER_LIN;
          rSum += oceanCol[0] * w;
          gSum += oceanCol[1] * w;
          bSum += oceanCol[2] * w;
          wSum += w;
          continue;
        }
        const nsi = tileIdx(tx, tz);
        const nov = overlays[nsi] as TileOverlayId;
        const isBridge = Boolean(bridgeTiles && bridgeTiles[nsi] !== 0);
        const isW = isBridge || isWaterOverlay(nov) || (collision[nsi] & CollisionFlag.WATER) !== 0;
        if (!isW) continue;
        const effOv = isWaterOverlay(nov) ? nov : TileOverlay.WATER_RIVER;
        const nTone = waterTone ? waterTone[nsi] : 0;
        const nSewer = nTone === 2 && effOv !== TileOverlay.WATER_OCEAN;
        const nSwamp =
          effOv === TileOverlay.SWAMP_WATER ||
          (nTone === 1 && effOv !== TileOverlay.WATER_OCEAN && effOv !== TileOverlay.WATER_RIVER);
        const nCol = nSewer
          ? SEWER_WATER_LIN
          : nSwamp
            ? SWAMP_WATER_LIN
            : (OVERLAY_LINEAR.get(effOv) ?? DEFAULT_WATER_LIN);
        rSum += nCol[0] * w;
        gSum += nCol[1] * w;
        bSum += nCol[2] * w;
        mSum += (nSwamp || nSewer ? 1.0 : 0.0) * w;
        wSum += w;
      }
    }

    if (wSum > 0) {
      const inv = 1 / wSum;
      const j = 1 + tileJitter(vx, vz) * 0.025;
      out[0] = Math.min(1, rSum * inv * j);
      out[1] = Math.min(1, gSum * inv * j);
      out[2] = Math.min(1, bSum * inv * j);
      out[3] = mSum * inv;
    } else {
      out[0] = fbCol[0];
      out[1] = fbCol[1];
      out[2] = fbCol[2];
      out[3] = fbMurky;
    }

    waterCornerCache[o4] = out[0];
    waterCornerCache[o4 + 1] = out[1];
    waterCornerCache[o4 + 2] = out[2];
    waterCornerCache[o4 + 3] = out[3];
    waterCornerReady[cIdx] = 1;
  };

  const pushWaterQuad = (tx: number, tz: number, si: number, ov: TileOverlayId) => {
    const tone = waterTone ? waterTone[si] : 0;
    const isSewer = tone === 2 && ov !== TileOverlay.WATER_OCEAN;
    const isSwamp =
      ov === TileOverlay.SWAMP_WATER ||
      (tone === 1 && ov !== TileOverlay.WATER_OCEAN && ov !== TileOverlay.WATER_RIVER);
    const fbMurky = isSwamp || isSewer ? 1.0 : 0.0;
    const fbCol = isSewer
      ? SEWER_WATER_LIN
      : isSwamp
        ? SWAMP_WATER_LIN
        : (OVERLAY_LINEAR.get(ov) ?? DEFAULT_WATER_LIN);

    const lx = tx - minX;
    const lz = tz - minZ;
    const r0 = lz * vertW + lx;
    const r1 = (lz + 1) * vertW + lx;
    const yNW = waterVertexY ? waterVertexY[r0] : -0.18;
    const yNE = waterVertexY ? waterVertexY[r0 + 1] : -0.18;
    const ySW = waterVertexY ? waterVertexY[r1] : -0.18;
    const ySE = waterVertexY ? waterVertexY[r1 + 1] : -0.18;

    const sNW = isDryCorner(tx, tz);
    const sNE = isDryCorner(tx + 1, tz);
    const sSW = isDryCorner(tx, tz + 1);
    const sSE = isDryCorner(tx + 1, tz + 1);

    sampleWaterCorner(tx, tz, fbCol, fbMurky, cNW);
    sampleWaterCorner(tx + 1, tz, fbCol, fbMurky, cNE);
    sampleWaterCorner(tx, tz + 1, fbCol, fbMurky, cSW);
    sampleWaterCorner(tx + 1, tz + 1, fbCol, fbMurky, cSE);

    const x0 = tx;
    const x1 = tx + 1;
    const z0 = tz;
    const z1 = tz + 1;

    const wRealm = ov === TileOverlay.WATER_OCEAN ? -1 : tileRealmId[si];
    const wb = getWaterBucket(wRealm);
    wb.pos.push(x0, yNW, z0, x0, ySW, z1, x1, yNE, z0);
    wb.norm.push(sNW, 1, cNW[3], sSW, 1, cSW[3], sNE, 1, cNE[3]);
    wb.uv.push(x0, z0, x0, z1, x1, z0);
    wb.col.push(cNW[0], cNW[1], cNW[2], 1, cSW[0], cSW[1], cSW[2], 1, cNE[0], cNE[1], cNE[2], 1);
    wb.pos.push(x1, yNE, z0, x0, ySW, z1, x1, ySE, z1);
    wb.norm.push(sNE, 1, cNE[3], sSW, 1, cSW[3], sSE, 1, cSE[3]);
    wb.uv.push(x1, z0, x0, z1, x1, z1);
    wb.col.push(cNE[0], cNE[1], cNE[2], 1, cSW[0], cSW[1], cSW[2], 1, cSE[0], cSE[1], cSE[2], 1);
  };

  for (let tz = minZ; tz < maxZ; tz++) {
    for (let tx = minX; tx < maxX; tx++) {
      const si = tileIdx(tx, tz);
      const bId = buildingIds[si];
      const colMask = collision[si];
      const ov = overlays[si] as TileOverlayId;

      if (plane > 0) {
        if (bId !== 0 || (colMask & FULL_WALK_BLOCK) !== 0 || ov === TileOverlay.NONE) continue;
      }

      const shapeRaw = overlayShapes[si];
      const shape = (shapeRaw <= 11 ? shapeRaw : 0) as OverlayShape;
      const rot = overlayRotations[si] & 3;

      const isBridgeTile = plane === 0 && Boolean(bridgeTiles && bridgeTiles[si] !== 0);
      if (plane === 0 && (isBridgeTile || isWaterOverlay(ov) || (colMask & CollisionFlag.WATER) !== 0)) {
        const waterOv = isWaterOverlay(ov) ? ov : TileOverlay.WATER_RIVER;
        pushWaterQuad(tx, tz, si, waterOv);
        pushTerrainTri(tx, tz, si, [0, 0], [0, 1], [1, 0], 'road_gravel_dirt', 0.42, false, null, false, 1, true);
        pushTerrainTri(tx, tz, si, [1, 0], [0, 1], [1, 1], 'road_gravel_dirt', 0.42, false, null, false, 1, true);
        continue;
      }

      const tileUnderlay = underlays[si];
      const tileRealm = tileRealmId[si];
      if (plane === 0 && bId === 0 && tileUnderlay !== TileUnderlay.VOID_BLACK && waterVertexY) {
        const lx = tx - minX;
        const lz = tz - minZ;
        const r0 = lz * vertW + lx;
        const r1 = (lz + 1) * vertW + lx;
        const hNW = heights[r0];
        const hNE = heights[r0 + 1];
        const hSW = heights[r1];
        const hSE = heights[r1 + 1];
        const wNW = waterVertexY[r0];
        const wNE = waterVertexY[r0 + 1];
        const wSW = waterVertexY[r1];
        const wSE = waterVertexY[r1 + 1];
        if (hNW < wNW + 0.02 || hNE < wNE + 0.02 || hSW < wSW + 0.02 || hSE < wSE + 0.02) {
          let nearWaterOv: TileOverlayId | null = null;
          for (let oz = -1; oz <= 1 && nearWaterOv === null; oz++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oz === 0) continue;
              const nx = tx + ox;
              const nz = tz + oz;
              if (nx < 0 || nz < 0 || nx >= worldSize || nz >= worldSize) continue;
              const nsi = tileIdx(nx, nz);
              if (tileRealmId[nsi] !== tileRealm) continue;
              if (isWaterTileAt(nx, nz)) {
                const nov = overlays[nsi] as TileOverlayId;
                nearWaterOv = isWaterOverlay(nov) ? nov : TileOverlay.WATER_RIVER;
                break;
              }
            }
          }
          if (nearWaterOv !== null && !(tileRealm >= 0 && nearWaterOv === TileOverlay.WATER_OCEAN)) {
            pushWaterQuad(tx, tz, si, nearWaterOv);
          }
        }
      }

      let effectiveShape: OverlayShape = ov === TileOverlay.NONE ? 0 : shape;
      let effectiveRot = rot;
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

      const ovColor = ov !== TileOverlay.NONE ? (OVERLAY_LINEAR.get(ov) ?? null) : null;
      const tileMod = 1 + tileJitter(tx, tz) * 0.032;
      const def = SHAPE_DEFS[effectiveShape] ?? SHAPE_DEFS[0];

      const uId = underlays[si];
      const isSnowUnderlay = uId === TileUnderlay.SNOW || uId === TileUnderlay.ICE_GROUND;
      const isSwampUnderlay = uId === TileUnderlay.SWAMP_MUD || uId === TileUnderlay.SWAMP_MOSS;
      const isCanyonUnderlay = uId === TileUnderlay.CANYON_SANDSTONE;
      const underlayTex: TextureBakeId = isSnowUnderlay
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
        pushTerrainTri(tx, tz, si, p0, p1, p2, underlayTex, isSnowUnderlay ? 0.36 : 0.45, false, null, false, 1);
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
            si,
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

  const terrainBuckets: BuiltTerrainBucket[] = [];
  for (const entry of buckets.values()) {
    if (entry.data.pos.length === 0) continue;
    terrainBuckets.push({
      texId: entry.texId,
      realmId: entry.realmId,
      pos: new Float32Array(entry.data.pos),
      norm: new Float32Array(entry.data.norm),
      uv: new Float32Array(entry.data.uv),
      col: new Float32Array(entry.data.col),
    });
  }

  const waterBucketsOut: BuiltWaterBucket[] = [];
  for (const [realmId, wb] of waterBuckets) {
    if (wb.pos.length === 0) continue;
    waterBucketsOut.push({
      realmId,
      pos: new Float32Array(wb.pos),
      norm: new Float32Array(wb.norm),
      uv: new Float32Array(wb.uv),
      col: new Float32Array(wb.col),
    });
  }

  return {
    jobId,
    key,
    plane,
    cx,
    cz,
    centerX: minX + spanX * 0.5,
    centerZ: minZ + spanZ * 0.5,
    terrainBuckets: terrainBuckets,
    waterBuckets: waterBucketsOut,
  };
}

// Worker runtime handler (runs ONLY inside DedicatedWorkerGlobalScope!)
const workerScope =
  typeof self !== 'undefined' && typeof document === 'undefined' && typeof (self as { postMessage?: unknown }).postMessage === 'function'
    ? (self as unknown as {
        onmessage: ((ev: MessageEvent<TerrainChunkJob>) => void) | null;
        postMessage(msg: unknown, transfer?: Transferable[]): void;
      })
    : null;

if (workerScope) {
  workerScope.onmessage = (ev) => {
    const job = ev.data;
    if (!job || typeof job.key !== 'string') return;
    const result = buildTerrainChunkSlice(job);
    const transfers: Transferable[] = [];
    for (let i = 0; i < result.terrainBuckets.length; i++) {
      const b = result.terrainBuckets[i];
      transfers.push(b.pos.buffer, b.norm.buffer, b.uv.buffer, b.col.buffer);
    }
    for (let i = 0; i < result.waterBuckets.length; i++) {
      const w = result.waterBuckets[i];
      transfers.push(w.pos.buffer, w.norm.buffer, w.uv.buffer, w.col.buffer);
    }
    workerScope.postMessage(result, transfers);
  };
}
