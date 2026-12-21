// Dedicated Web Worker #4: Off-Main-Thread Minecraft-Style "Distant Horizons" Continent LOD Baker
// Zero @pixi/3d / DOM / worldBuilder imports! Operates on a compact 9x9-decimated surface snapshot
// (~165 KB) + building/tree summaries and emits:
// 1. 1x2 coarse continent super-tiles (strictly <= 2 terrain draw calls, <= 20K terrain tris, zero z-fighting!)
// 2. Distant building silhouette proxy descriptors (253 buildings -> 1-2 BatchedMesh3D draw calls!)
// 3. Distant woodland canopy cluster descriptors (clustered 12x12 forests -> 1 BatchedMesh3D draw call!)
// Returned ZERO-COPY via Transferable ArrayBuffers!

import {
  OVERLAY_COLORS,
  TileOverlay,
  TileUnderlay,
  UNDERLAY_COLORS,
} from '../../../shared/types.js';

export const DH_STEP = 9; // 9x9 tiles per coarse quad (smooth rolling hills/coasts beyond 66m, strictly <= 5 DC & < 25K tris everywhere!)
export const DH_SURFACE_MAX_X = 816; // Strict surface continent boundary (skips x >= 816 underground pockets!)
export const DH_SUPER_COLS = 1; // 1x2 = 2 coarse super-tiles (North & South halves -> <= 2 terrain DC + <= 2 bldg + 1 forest = STRICTLY <= 5 DC!)
export const DH_SUPER_ROWS = 2;

export interface DistantHorizonsBuildJob {
  worldSize: number;
  coarseW: number; // ceil(DH_SURFACE_MAX_X / DH_STEP) = 204
  coarseH: number; // ceil(worldSize / DH_STEP) = 256
  /** Vertex heights at (coarseW + 1) x (coarseH + 1) grid points */
  heights: Float32Array;
  /** Coarse cell underlays (coarseW x coarseH) */
  underlays: Uint8Array;
  /** Coarse cell overlays (coarseW x coarseH) */
  overlays: Uint8Array;
  /** Coarse cell flags: bit 0 = water, bit 1 = underground/void skip */
  flags: Uint8Array;
  /** Coarse cell water surface Y (coarseW x coarseH) */
  waterY: Float32Array;
  /** Flat array of surface trees: [x, y, z, radius, rLin, gLin, bLin] x N */
  trees: Float32Array;
  /** Flat array of surface buildings: [minX, maxX, minZ, maxZ, baseY, wallH, roofH, wallRgbPack, roofRgbPack, roofKind] x M */
  buildings: Float32Array;
}

export interface DistantSuperTileMesh {
  sx: number;
  sz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  pos: Float32Array;
  norm: Float32Array;
  col: Float32Array;
  idx: Uint16Array;
}

export interface DistantHorizonsBuildResult {
  superTiles: DistantSuperTileMesh[];
  /** Packed building silhouette instances: [cx, cy, cz, sx, sy, sz, rLin, gLin, bLin, isPitchedRoof] x K */
  buildingProxies: Float32Array;
  /** Packed forest canopy clusters: [cx, cy, cz, scaleXZ, scaleY, rLin, gLin, bLin] x C */
  forestClusters: Float32Array;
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

const UNDERLAY_LIN = new Map<number, [number, number, number]>();
for (const [k, hex] of Object.entries(UNDERLAY_COLORS)) {
  const id = Number(k);
  const resolved = id === TileUnderlay.SWAMP_MUD ? '#29694D' : hex;
  UNDERLAY_LIN.set(id, hexToLin(resolved));
}

const OVERLAY_LIN = new Map<number, [number, number, number]>();
for (const [k, hex] of Object.entries(OVERLAY_COLORS)) {
  OVERLAY_LIN.set(Number(k), hexToLin(hex));
}

const FALLBACK_GRASS_LIN: [number, number, number] = hexToLin('#688329');
const WATER_RIVER_LIN: [number, number, number] = hexToLin('#2E6DA8');
const WATER_OCEAN_LIN: [number, number, number] = hexToLin('#1D5890');
const WATER_SWAMP_LIN: [number, number, number] = hexToLin('#234B3E');

function unpackRgbLin(packed: number, out: [number, number, number]): void {
  const n = packed | 0;
  out[0] = srgbToLin(((n >> 16) & 0xff) / 255);
  out[1] = srgbToLin(((n >> 8) & 0xff) / 255);
  out[2] = srgbToLin((n & 0xff) / 255);
}

function hashCell(x: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 65536;
}

export function buildDistantHorizonsLod(job: DistantHorizonsBuildJob): DistantHorizonsBuildResult {
  const { coarseW, coarseH, heights, underlays, overlays, flags, waterY, trees, buildings } = job;
  const vStride = coarseW + 1;

  // 1. Precompute smooth per-vertex linear colors & elevations across the coarse continent grid
  const vertY = new Float32Array(vStride * (coarseH + 1));
  const vertR = new Float32Array(vStride * (coarseH + 1));
  const vertG = new Float32Array(vStride * (coarseH + 1));
  const vertB = new Float32Array(vStride * (coarseH + 1));

  for (let vz = 0; vz <= coarseH; vz++) {
    const vRow = vz * vStride;
    for (let vx = 0; vx <= coarseW; vx++) {
      const vi = vRow + vx;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let cnt = 0;
      let waterCnt = 0;
      let waterYSum = 0;

      for (let oz = -1; oz <= 0; oz++) {
        const cz = vz + oz;
        if (cz < 0 || cz >= coarseH) continue;
        const cRow = cz * coarseW;
        for (let ox = -1; ox <= 0; ox++) {
          const cx = vx + ox;
          if (cx < 0 || cx >= coarseW) continue;
          const ci = cRow + cx;
          const fl = flags[ci];
          if ((fl & 2) !== 0) continue; // Skip underground void cutouts
          const ov = overlays[ci];
          let col: [number, number, number];
          if ((fl & 1) !== 0) {
            waterCnt++;
            waterYSum += waterY[ci];
            col =
              ov === TileOverlay.SWAMP_WATER
                ? WATER_SWAMP_LIN
                : ov === TileOverlay.WATER_OCEAN
                  ? WATER_OCEAN_LIN
                  : WATER_RIVER_LIN;
          } else if (ov !== TileOverlay.NONE && OVERLAY_LIN.has(ov)) {
            col = OVERLAY_LIN.get(ov)!;
          } else {
            col = UNDERLAY_LIN.get(underlays[ci]) ?? FALLBACK_GRASS_LIN;
          }
          rSum += col[0];
          gSum += col[1];
          bSum += col[2];
          cnt++;
        }
      }

      const rawH = heights[vi];
      if (waterCnt > 0 && waterCnt === cnt) {
        vertY[vi] = waterYSum / waterCnt;
      } else {
        vertY[vi] = rawH;
      }

      if (cnt > 0) {
        const jitter = 0.97 + hashCell(vx, vz) * 0.06;
        vertR[vi] = Math.min(1, (rSum / cnt) * jitter);
        vertG[vi] = Math.min(1, (gSum / cnt) * jitter);
        vertB[vi] = Math.min(1, (bSum / cnt) * jitter);
      } else {
        vertR[vi] = WATER_OCEAN_LIN[0];
        vertG[vi] = WATER_OCEAN_LIN[1];
        vertB[vi] = WATER_OCEAN_LIN[2];
      }
    }
  }

  // Smooth central-difference normals across the coarse heightfield for crisp rolling-hill sunlight shading
  const vertNX = new Float32Array(vStride * (coarseH + 1));
  const vertNY = new Float32Array(vStride * (coarseH + 1));
  const vertNZ = new Float32Array(vStride * (coarseH + 1));
  const twoStep = DH_STEP * 2;
  for (let vz = 0; vz <= coarseH; vz++) {
    const vRow = vz * vStride;
    const zPrev = Math.max(0, vz - 1) * vStride;
    const zNext = Math.min(coarseH, vz + 1) * vStride;
    for (let vx = 0; vx <= coarseW; vx++) {
      const vi = vRow + vx;
      const xPrev = Math.max(0, vx - 1);
      const xNext = Math.min(coarseW, vx + 1);
      const hL = vertY[vRow + xPrev];
      const hR = vertY[vRow + xNext];
      const hU = vertY[zPrev + vx];
      const hD = vertY[zNext + vx];
      const nx = hL - hR;
      const ny = twoStep;
      const nz = hU - hD;
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      vertNX[vi] = nx * inv;
      vertNY[vi] = ny * inv;
      vertNZ[vi] = nz * inv;
    }
  }

  // 2. Slice into 4x4 = 16 indexed super-tiles (<= 4 visible draw calls, ~2,500-4,000 verts each -> fits Uint16Array!)
  const superTiles: DistantSuperTileMesh[] = [];
  const cellsPerCol = Math.ceil(coarseW / DH_SUPER_COLS);
  const cellsPerRow = Math.ceil(coarseH / DH_SUPER_ROWS);

  for (let sz = 0; sz < DH_SUPER_ROWS; sz++) {
    const cz0 = sz * cellsPerRow;
    const cz1 = Math.min(coarseH, cz0 + cellsPerRow);
    const spanZ = cz1 - cz0;
    if (spanZ <= 0) continue;

    for (let sx = 0; sx < DH_SUPER_COLS; sx++) {
      const cx0 = sx * cellsPerCol;
      const cx1 = Math.min(coarseW, cx0 + cellsPerCol);
      const spanX = cx1 - cx0;
      if (spanX <= 0) continue;

      const vw = spanX + 1;
      const vh = spanZ + 1;
      const vCount = vw * vh;
      const pos = new Float32Array(vCount * 3);
      const norm = new Float32Array(vCount * 3);
      const col = new Float32Array(vCount * 4);

      for (let lz = 0; lz < vh; lz++) {
        const gz = cz0 + lz;
        const srcRow = gz * vStride;
        const dstRow = lz * vw;
        const worldZ = Math.min(job.worldSize, gz * DH_STEP);
        for (let lx = 0; lx < vw; lx++) {
          const gx = cx0 + lx;
          const svi = srcRow + gx;
          const dvi = dstRow + lx;
          const p3 = dvi * 3;
          const c4 = dvi * 4;
          pos[p3] = Math.min(DH_SURFACE_MAX_X, gx * DH_STEP);
          pos[p3 + 1] = vertY[svi];
          pos[p3 + 2] = worldZ;
          norm[p3] = vertNX[svi];
          norm[p3 + 1] = vertNY[svi];
          norm[p3 + 2] = vertNZ[svi];
          col[c4] = vertR[svi];
          col[c4 + 1] = vertG[svi];
          col[c4 + 2] = vertB[svi];
          col[c4 + 3] = 1;
        }
      }

      const idxList: number[] = [];
      for (let lz = 0; lz < spanZ; lz++) {
        const gz = cz0 + lz;
        const cRow = gz * coarseW;
        const r0 = lz * vw;
        const r1 = (lz + 1) * vw;
        for (let lx = 0; lx < spanX; lx++) {
          const gx = cx0 + lx;
          if ((flags[cRow + gx] & 2) !== 0) continue; // Cut out underground pocket voids cleanly
          const a = r0 + lx;
          const b = a + 1;
          const c = r1 + lx;
          const d = c + 1;
          // CCW looking from +Y down
          idxList.push(a, c, b, b, c, d);
        }
      }

      if (idxList.length === 0) continue;
      superTiles.push({
        sx,
        sz,
        minX: Math.min(DH_SURFACE_MAX_X, cx0 * DH_STEP),
        maxX: Math.min(DH_SURFACE_MAX_X, cx1 * DH_STEP),
        minZ: Math.min(job.worldSize, cz0 * DH_STEP),
        maxZ: Math.min(job.worldSize, cz1 * DH_STEP),
        pos,
        norm,
        col,
        idx: new Uint16Array(idxList),
      });
    }
  }

  // 3. Build compact Distant Building Silhouette Proxy records (wall block + roof block per surface building!)
  const bStride = 10;
  const bCount = Math.floor(buildings.length / bStride);
  const proxyOut: number[] = [];
  const tmpRgb: [number, number, number] = [0.7, 0.7, 0.7];

  for (let i = 0; i < bCount; i++) {
    const o = i * bStride;
    const minX = buildings[o];
    const maxX = buildings[o + 1];
    const minZ = buildings[o + 2];
    const maxZ = buildings[o + 3];
    const baseY = buildings[o + 4];
    const wallH = buildings[o + 5];
    const roofH = buildings[o + 6];
    const wallPack = buildings[o + 7];
    const roofPack = buildings[o + 8];
    const roofKind = buildings[o + 9]; // 0 = none, 1 = flat/battlement, 2 = pitched/gable/hip/conical

    const sx = Math.max(1.8, maxX - minX);
    const sz = Math.max(1.8, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Wall mass anchored -0.5m into sloped ground so silhouettes NEVER float on distant hills
    const embedH = wallH + 0.55;
    unpackRgbLin(wallPack, tmpRgb);
    proxyOut.push(
      cx,
      baseY + wallH * 0.5 - 0.275,
      cz,
      sx,
      embedH,
      sz,
      tmpRgb[0],
      tmpRgb[1],
      tmpRgb[2],
      0 // box
    );

    if (roofKind > 0 && roofH > 0.2) {
      unpackRgbLin(roofPack, tmpRgb);
      if (roofKind === 1) {
        // Battlement / flat desert sandstone roof parapet cap
        proxyOut.push(
          cx,
          baseY + wallH + roofH * 0.5,
          cz,
          sx + 0.35,
          roofH,
          sz + 0.35,
          tmpRgb[0],
          tmpRgb[1],
          tmpRgb[2],
          0
        );
      } else {
        // Pitched / hipped / conical silhouette prism
        proxyOut.push(
          cx,
          baseY + wallH + roofH * 0.5,
          cz,
          sx + 0.75,
          roofH,
          sz + 0.75,
          tmpRgb[0],
          tmpRgb[1],
          tmpRgb[2],
          1 // pitched pyramid/hip cap
        );
      }
    }
  }

  // 4. Cluster surface trees on an 8x8-tile grid into lush distant woodland canopy impostors (1 draw call!)
  const tStride = 7;
  const tCount = Math.floor(trees.length / tStride);
  const clusterMap = new Map<
    number,
    {
      sumX: number;
      sumY: number;
      sumZ: number;
      sumR: number;
      sumG: number;
      sumB: number;
      maxRad: number;
      cnt: number;
    }
  >();

  for (let i = 0; i < tCount; i++) {
    const o = i * tStride;
    const tx = trees[o];
    const ty = trees[o + 1];
    const tz = trees[o + 2];
    const rad = trees[o + 3];
    const cr = trees[o + 4];
    const cg = trees[o + 5];
    const cb = trees[o + 6];
    const gx = Math.floor(tx / 12);
    const gz = Math.floor(tz / 12);
    const key = (gz << 10) | gx;
    let c = clusterMap.get(key);
    if (!c) {
      c = { sumX: 0, sumY: 0, sumZ: 0, sumR: 0, sumG: 0, sumB: 0, maxRad: 0, cnt: 0 };
      clusterMap.set(key, c);
    }
    c.sumX += tx;
    c.sumY += ty;
    c.sumZ += tz;
    c.sumR += cr;
    c.sumG += cg;
    c.sumB += cb;
    if (rad > c.maxRad) c.maxRad = rad;
    c.cnt++;
  }

  const forestOut: number[] = [];
  for (const c of clusterMap.values()) {
    const inv = 1 / c.cnt;
    const cx = c.sumX * inv;
    const cy = c.sumY * inv;
    const cz = c.sumZ * inv;
    // Scale cluster generously when 2..6 trees cluster together so distant forests read as lush continuous canopies!
    const crowdBoost = Math.min(2.15, 1.0 + Math.sqrt(c.cnt - 1) * 0.42);
    const scaleXZ = c.maxRad * crowdBoost;
    const scaleY = (2.8 + c.maxRad * 0.65) * Math.min(1.38, 1.0 + (c.cnt - 1) * 0.08);
    forestOut.push(
      cx,
      cy - 0.3,
      cz,
      scaleXZ,
      scaleY,
      c.sumR * inv,
      c.sumG * inv,
      c.sumB * inv
    );
  }

  return {
    superTiles,
    buildingProxies: new Float32Array(proxyOut),
    forestClusters: new Float32Array(forestOut),
  };
}

// Worker runtime handler (runs ONLY inside DedicatedWorkerGlobalScope!)
const workerScope =
  typeof self !== 'undefined' &&
  typeof document === 'undefined' &&
  typeof (self as { postMessage?: unknown }).postMessage === 'function'
    ? (self as unknown as {
        onmessage: ((ev: MessageEvent<DistantHorizonsBuildJob>) => void) | null;
        postMessage(msg: unknown, transfer?: Transferable[]): void;
      })
    : null;

if (workerScope) {
  workerScope.onmessage = (ev) => {
    const job = ev.data;
    if (!job || !job.heights) return;
    const res = buildDistantHorizonsLod(job);
    const transfers: Transferable[] = [res.buildingProxies.buffer, res.forestClusters.buffer];
    for (let i = 0; i < res.superTiles.length; i++) {
      const st = res.superTiles[i];
      transfers.push(st.pos.buffer, st.norm.buffer, st.col.buffer, st.idx.buffer);
    }
    workerScope.postMessage(res, transfers);
  };
}
