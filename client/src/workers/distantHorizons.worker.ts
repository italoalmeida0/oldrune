// Dedicated Web Worker #4: True Minecraft "distant-horizons-core" PRO MAX Multi-Ring LOD Baker
// Zero @pixi/3d / DOM / worldBuilder imports! Operates on a compact 2x2-tile area-averaged surface snapshot
// (408 x 512 cells over x < 816) + building/wall/bridge/tree summaries and emits ZERO-COPY Transferables:
// 1. Ring 1 — Near Detail Terrain LOD (2x2 step, 4x4 chunks, 74m–226m) w/ -3.5m boundary & shoreline skirts
// 2. Ring 2 — Mid Detail Terrain LOD (4x4 step, 1x2 chunks, 210m–485m) w/ slope/valley AO & skirts
// 3. Ring 3 — Far Horizon Terrain LOD (8x8 step, 1x1 chunk, 465m–960m) w/ sweeping peaks/oceans & skirts
// 4. Separate Glistening Distant Water Layer (smooth per-vertex coastal & estuary blend + endless 960m ocean apron, 1 mesh!)
// 5. Multi-Part Distant Architectural Landmarks (castles/towers/steeples/windmills/GE + city walls + bridges!)
// 6. Two-Tier Species-Colored Woodland Canopies (6x6 near + 11x11 mid/far, deciduous & conical pine kinds!)

export const DH_BASE_STEP = 2; // 2x2-tile base detail snapshot (razor-crisp roads, walls & riverbanks!)
export const DH_STEP = DH_BASE_STEP; // Backwards-compatible alias
export const DH_SURFACE_MAX_X = 816; // Strict surface continent boundary (skips x >= 816 underground pockets!)

// Cell flag bits packed into top byte (bits 24..31) of `cellPacked`
export const DH_CELL_HAS_WATER = 1 << 0;
export const DH_CELL_ALL_WATER = 1 << 1;
export const DH_CELL_UNDERGROUND = 1 << 2;
export const DH_CELL_OCEAN = 1 << 3;
export const DH_CELL_SWAMP_WATER = 1 << 4;
export const DH_CELL_BRIDGE = 1 << 5;
export const DH_CELL_ROAD = 1 << 6;

// Building landmark archetype hints packed in `buildings[o + 10]`
export const DH_BLDG_NORMAL = 0;
export const DH_BLDG_CASTLE = 1; // 4 corner turrets + battlements + optional central keep spire
export const DH_BLDG_CHURCH = 2; // nave + tall bell-tower steeple
export const DH_BLDG_WINDMILL = 3; // tapered tower + conical cap + crossed sail arms
export const DH_BLDG_TOWER = 4; // tall watchtower/wizard tower w/ parapet crown
export const DH_BLDG_GRAND_EXCHANGE = 5; // marble rotunda + 4 corner pillars + central pavilion
export const DH_BLDG_COURTYARD = 6; // hollow 4-wing walled courtyard fortress (Varrock Palace, Black Knights' Fortress, etc.)

export const DH_BLDG_INPUT_STRIDE = 11;
export const DH_WALL_INPUT_STRIDE = 8; // [cx, cy, cz, sx, sy, sz, rgbPack, isBridge]
export const DH_TREE_INPUT_STRIDE = 8; // [x, y, z, radius, rLin, gLin, bLin, isConifer]

export interface DistantHorizonsBuildJob {
  worldSize: number;
  baseW: number; // ceil(DH_SURFACE_MAX_X / 2) = 408
  baseH: number; // ceil(worldSize / 2) = 512
  /** Exact terrain vertex heights at (baseW + 1) x (baseH + 1) 2-tile grid points */
  heights: Float32Array;
  /** Packed per-2x2-cell surface descriptor: bits 0..23 = area-averaged sRGB 0xRRGGBB, bits 24..31 = DH_CELL_* flags */
  cellPacked: Uint32Array;
  /** Per-2x2-cell water surface Y */
  waterY: Float32Array;
  /** Surface trees: [x, y, z, radius, rLin, gLin, bLin, isConifer] x N */
  trees: Float32Array;
  /** Surface buildings: [minX, maxX, minZ, maxZ, baseY, wallH, roofH, wallRgbPack, roofRgbPack, roofKind, landmarkKind] x M */
  buildings: Float32Array;
  /** Merged city perimeter wall runs & stone bridges: [cx, cy, cz, sx, sy, sz, rgbPack, isBridge] x W */
  wallSegments: Float32Array;
}

export interface DistantLodChunkMesh {
  ring: 1 | 2 | 3;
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

export interface DistantWaterMesh {
  sx: number;
  sz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  pos: Float32Array;
  /** Packed water attributes in normal: x = shoreFactor (0..1), y = 1.0, z = murky (0..1) */
  norm: Float32Array;
  col: Float32Array;
  idx: Uint16Array | Uint32Array;
}

export interface DistantHorizonsBuildResult {
  /** Hierarchical 3-ring terrain LOD meshes (Ring 1: 2x2, Ring 2: 4x4, Ring 3: 8x8) */
  terrainChunks: DistantLodChunkMesh[];
  /** Separate glistening distant water layer (2x2 rivers/moats/coasts + 8x8 deep oceans) */
  waterMeshes: DistantWaterMesh[];
  /** Packed building + city wall + bridge proxy instances: [cx, cy, cz, sx, sy, sz, rLin, gLin, bLin, geomKind] x K (geomKind: 0=block, 1=roof) */
  buildingProxies: Float32Array;
  /** Packed woodland canopy clusters: [cx, cy, cz, scaleXZ, scaleY, rLin, gLin, bLin, isConifer, tier] x C (tier: 0=near 6x6, 1=far 11x11) */
  forestClusters: Float32Array;
}

const SRGB_TO_LIN_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LIN_LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function unpackRgbLin(packed: number, out: [number, number, number]): void {
  const n = packed | 0;
  out[0] = SRGB_TO_LIN_LUT[(n >> 16) & 0xff];
  out[1] = SRGB_TO_LIN_LUT[(n >> 8) & 0xff];
  out[2] = SRGB_TO_LIN_LUT[n & 0xff];
}

function hexToLinTuple(hex: number): [number, number, number] {
  return [
    SRGB_TO_LIN_LUT[(hex >> 16) & 0xff],
    SRGB_TO_LIN_LUT[(hex >> 8) & 0xff],
    SRGB_TO_LIN_LUT[hex & 0xff],
  ];
}

function hashCell(x: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 65536;
}

// 1:1 Near-Water Matched HDOS palette (linear RGB matching OVERLAY_COLORS in shared/types.ts & terrainChunk.worker.ts!)
const WATER_MID_OCEAN_LIN = hexToLinTuple(0x2e6fa3); // Exact OVERLAY_COLORS[WATER_OCEAN] match!
const WATER_DEEP_OCEAN_LIN = hexToLinTuple(0x2c6ba0); // Subtle far-sea depth matching near WATER_OCEAN within <= 2 RGB!
const WATER_RIVER_LIN = hexToLinTuple(0x5e8ec2); // Exact OVERLAY_COLORS[WATER_RIVER] match!
const WATER_SWAMP_LIN = hexToLinTuple(0x20483b); // Exact SWAMP_WATER_LIN match!
const RIVERBED_LIN = hexToLinTuple(0x3a473c); // Sub-water dark riverbed/seafloor tint (never bright green!)

interface LevelGrid {
  w: number;
  h: number;
  step: number;
  vY: Float32Array;
  vR: Float32Array;
  vG: Float32Array;
  vB: Float32Array;
  vNX: Float32Array;
  vNY: Float32Array;
  vNZ: Float32Array;
  cellFlags: Uint8Array;
}

/**
 * Computes smooth central-difference normals + slope/valley baked ambient occlusion for any LOD level.
 */
function computeNormalsAndAo(
  w: number,
  h: number,
  step: number,
  vY: Float32Array,
  vR: Float32Array,
  vG: Float32Array,
  vB: Float32Array,
  bakeValleyAo: boolean
): { vNX: Float32Array; vNY: Float32Array; vNZ: Float32Array } {
  const vStride = w + 1;
  const count = vStride * (h + 1);
  const vNX = new Float32Array(count);
  const vNY = new Float32Array(count);
  const vNZ = new Float32Array(count);
  const twoStep = step * 2;

  for (let vz = 0; vz <= h; vz++) {
    const row = vz * vStride;
    const zPrev = Math.max(0, vz - 1) * vStride;
    const zNext = Math.min(h, vz + 1) * vStride;
    for (let vx = 0; vx <= w; vx++) {
      const vi = row + vx;
      const xPrev = Math.max(0, vx - 1);
      const xNext = Math.min(w, vx + 1);
      const hC = vY[vi];
      const hL = vY[row + xPrev];
      const hR = vY[row + xNext];
      const hU = vY[zPrev + vx];
      const hD = vY[zNext + vx];

      const nx = hL - hR;
      const ny = twoStep;
      const nz = hU - hD;
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      const nny = ny * inv;
      vNX[vi] = nx * inv;
      vNY[vi] = nny;
      vNZ[vi] = nz * inv;

      if (bakeValleyAo) {
        // Discrete Laplacian curvature: negative in concave valleys, positive on sunlit ridges/peaks
        const avgNeighbors = 0.25 * (hL + hR + hU + hD);
        const lap = hC - avgNeighbors;
        const valleyDark = lap < -0.05 ? Math.max(-0.14, lap * 0.12) : Math.min(0.06, lap * 0.05);
        // Slight crevice darkening on steep cliff walls for readable topography
        const slopeShade = 0.9 + 0.1 * nny;
        const ao = Math.max(0.76, Math.min(1.08, slopeShade + valleyDark));
        vR[vi] = Math.min(1, vR[vi] * ao);
        vG[vi] = Math.min(1, vG[vi] * ao);
        vB[vi] = Math.min(1, vB[vi] * ao);
      }
    }
  }

  return { vNX, vNY, vNZ };
}

/**
 * Builds Level 1 (2x2) vertex grid from the compact packed 2x2 cell snapshot.
 */
function buildBaseLevelGrid(job: DistantHorizonsBuildJob): {
  grid: LevelGrid;
  cellR: Float32Array;
  cellG: Float32Array;
  cellB: Float32Array;
  cellFlags: Uint8Array;
} {
  const { baseW, baseH, heights, cellPacked, waterY } = job;
  const cellCount = baseW * baseH;
  const cellR = new Float32Array(cellCount);
  const cellG = new Float32Array(cellCount);
  const cellB = new Float32Array(cellCount);
  const cellFlags = new Uint8Array(cellCount);

  for (let i = 0; i < cellCount; i++) {
    const p = cellPacked[i];
    const fl = (p >>> 24) & 0xff;
    cellFlags[i] = fl;
    if ((fl & DH_CELL_ALL_WATER) !== 0) {
      cellR[i] = RIVERBED_LIN[0];
      cellG[i] = RIVERBED_LIN[1];
      cellB[i] = RIVERBED_LIN[2];
    } else {
      cellR[i] = SRGB_TO_LIN_LUT[(p >> 16) & 0xff];
      cellG[i] = SRGB_TO_LIN_LUT[(p >> 8) & 0xff];
      cellB[i] = SRGB_TO_LIN_LUT[p & 0xff];
    }
  }

  const vStride = baseW + 1;
  const vCount = vStride * (baseH + 1);
  const vY = new Float32Array(vCount);
  const vR = new Float32Array(vCount);
  const vG = new Float32Array(vCount);
  const vB = new Float32Array(vCount);

  for (let vz = 0; vz <= baseH; vz++) {
    const vRow = vz * vStride;
    for (let vx = 0; vx <= baseW; vx++) {
      const vi = vRow + vx;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      let waterOnlyCnt = 0;
      let validCnt = 0;
      let waterYMin = Infinity;

      for (let oz = -1; oz <= 0; oz++) {
        const cz = vz + oz;
        if (cz < 0 || cz >= baseH) continue;
        const cRow = cz * baseW;
        for (let ox = -1; ox <= 0; ox++) {
          const cx = vx + ox;
          if (cx < 0 || cx >= baseW) continue;
          const ci = cRow + cx;
          const fl = cellFlags[ci];
          if ((fl & DH_CELL_UNDERGROUND) !== 0) continue;
          validCnt++;
          if ((fl & DH_CELL_ALL_WATER) !== 0) {
            waterOnlyCnt++;
            if (waterY[ci] < waterYMin) waterYMin = waterY[ci];
            continue;
          }
          // Preserve crisp roads & bridges across shared vertices!
          const wt = (fl & (DH_CELL_ROAD | DH_CELL_BRIDGE)) !== 0 ? 2.2 : 1.0;
          rSum += cellR[ci] * wt;
          gSum += cellG[ci] * wt;
          bSum += cellB[ci] * wt;
          wSum += wt;
        }
      }

      const rawH = heights[vi];
      if (validCnt > 0 && waterOnlyCnt === validCnt) {
        // Pure riverbed/seafloor vertex stays cleanly recessed below the glistening water layer!
        const bedY = Math.min(rawH, waterYMin - 0.55);
        vY[vi] = bedY;
        vR[vi] = RIVERBED_LIN[0];
        vG[vi] = RIVERBED_LIN[1];
        vB[vi] = RIVERBED_LIN[2];
      } else {
        vY[vi] = rawH;
        if (wSum > 0) {
          const inv = 1 / wSum;
          const jitter = 0.98 + hashCell(vx, vz) * 0.04;
          vR[vi] = Math.min(1, rSum * inv * jitter);
          vG[vi] = Math.min(1, gSum * inv * jitter);
          vB[vi] = Math.min(1, bSum * inv * jitter);
        } else {
          vR[vi] = RIVERBED_LIN[0];
          vG[vi] = RIVERBED_LIN[1];
          vB[vi] = RIVERBED_LIN[2];
        }
      }
    }
  }

  const { vNX, vNY, vNZ } = computeNormalsAndAo(baseW, baseH, DH_BASE_STEP, vY, vR, vG, vB, true);
  return {
    grid: { w: baseW, h: baseH, step: DH_BASE_STEP, vY, vR, vG, vB, vNX, vNY, vNZ, cellFlags },
    cellR,
    cellG,
    cellB,
    cellFlags,
  };
}

/**
 * Downsamples a cell grid 2x2 -> 1 cell (area-averaged linear RGB w/ road-priority preservation) and builds its LevelGrid.
 */
function downsampleLevel(
  parentW: number,
  parentH: number,
  parentStep: number,
  parentVY: Float32Array,
  parentR: Float32Array,
  parentG: Float32Array,
  parentB: Float32Array,
  parentFlags: Uint8Array,
  parentWaterY: Float32Array
): {
  grid: LevelGrid;
  cellR: Float32Array;
  cellG: Float32Array;
  cellB: Float32Array;
  cellFlags: Uint8Array;
  waterY: Float32Array;
} {
  const w = Math.ceil(parentW / 2);
  const h = Math.ceil(parentH / 2);
  const step = parentStep * 2;
  const cellCount = w * h;
  const cellR = new Float32Array(cellCount);
  const cellG = new Float32Array(cellCount);
  const cellB = new Float32Array(cellCount);
  const cellFlags = new Uint8Array(cellCount);
  const waterY = new Float32Array(cellCount);

  for (let cz = 0; cz < h; cz++) {
    const pz0 = cz * 2;
    const pz1 = Math.min(parentH - 1, pz0 + 1);
    const dstRow = cz * w;
    for (let cx = 0; cx < w; cx++) {
      const px0 = cx * 2;
      const px1 = Math.min(parentW - 1, px0 + 1);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      let ugCnt = 0;
      let allWaterCnt = 0;
      let anyWater = false;
      let anyRoad = false;
      let anyBridge = false;
      let wYMin = Infinity;
      let total = 0;

      for (let pz = pz0; pz <= pz1; pz++) {
        const pRow = pz * parentW;
        for (let px = px0; px <= px1; px++) {
          const pi = pRow + px;
          const fl = parentFlags[pi];
          total++;
          if ((fl & DH_CELL_UNDERGROUND) !== 0) {
            ugCnt++;
            continue;
          }
          if ((fl & DH_CELL_HAS_WATER) !== 0) {
            anyWater = true;
            if (parentWaterY[pi] < wYMin) wYMin = parentWaterY[pi];
          }
          if ((fl & DH_CELL_ALL_WATER) !== 0) {
            allWaterCnt++;
            continue;
          }
          const isRd = (fl & (DH_CELL_ROAD | DH_CELL_BRIDGE)) !== 0;
          if (fl & DH_CELL_ROAD) anyRoad = true;
          if (fl & DH_CELL_BRIDGE) anyBridge = true;
          const wt = isRd ? 1.85 : 1.0;
          rSum += parentR[pi] * wt;
          gSum += parentG[pi] * wt;
          bSum += parentB[pi] * wt;
          wSum += wt;
        }
      }

      const di = dstRow + cx;
      const isUg = ugCnt === total;
      const isAllW = !isUg && allWaterCnt === total - ugCnt && total > ugCnt;
      let fl = 0;
      if (isUg) fl |= DH_CELL_UNDERGROUND;
      if (anyWater) fl |= DH_CELL_HAS_WATER;
      if (isAllW) fl |= DH_CELL_ALL_WATER;
      if (anyRoad) fl |= DH_CELL_ROAD;
      if (anyBridge) fl |= DH_CELL_BRIDGE;
      cellFlags[di] = fl;
      waterY[di] = Number.isFinite(wYMin) ? wYMin : -0.18;

      if (wSum > 0) {
        const inv = 1 / wSum;
        cellR[di] = rSum * inv;
        cellG[di] = gSum * inv;
        cellB[di] = bSum * inv;
      } else {
        cellR[di] = RIVERBED_LIN[0];
        cellG[di] = RIVERBED_LIN[1];
        cellB[di] = RIVERBED_LIN[2];
      }
    }
  }

  const pVStride = parentW + 1;
  const vStride = w + 1;
  const vCount = vStride * (h + 1);
  const vY = new Float32Array(vCount);
  const vR = new Float32Array(vCount);
  const vG = new Float32Array(vCount);
  const vB = new Float32Array(vCount);

  for (let vz = 0; vz <= h; vz++) {
    const pvz = Math.min(parentH, vz * 2);
    const pRow = pvz * pVStride;
    const dRow = vz * vStride;
    for (let vx = 0; vx <= w; vx++) {
      const pvx = Math.min(parentW, vx * 2);
      const vi = dRow + vx;
      vY[vi] = parentVY[pRow + pvx];

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      let allWaterCnt = 0;
      let validCnt = 0;

      for (let oz = -1; oz <= 0; oz++) {
        const cz = vz + oz;
        if (cz < 0 || cz >= h) continue;
        const cRow = cz * w;
        for (let ox = -1; ox <= 0; ox++) {
          const cx = vx + ox;
          if (cx < 0 || cx >= w) continue;
          const ci = cRow + cx;
          const fl = cellFlags[ci];
          if ((fl & DH_CELL_UNDERGROUND) !== 0) continue;
          validCnt++;
          if ((fl & DH_CELL_ALL_WATER) !== 0) {
            allWaterCnt++;
            continue;
          }
          const wt = (fl & (DH_CELL_ROAD | DH_CELL_BRIDGE)) !== 0 ? 1.8 : 1.0;
          rSum += cellR[ci] * wt;
          gSum += cellG[ci] * wt;
          bSum += cellB[ci] * wt;
          wSum += wt;
        }
      }

      if (wSum > 0 && !(validCnt > 0 && allWaterCnt === validCnt)) {
        const inv = 1 / wSum;
        vR[vi] = rSum * inv;
        vG[vi] = gSum * inv;
        vB[vi] = bSum * inv;
      } else {
        vR[vi] = RIVERBED_LIN[0];
        vG[vi] = RIVERBED_LIN[1];
        vB[vi] = RIVERBED_LIN[2];
      }
    }
  }

  const { vNX, vNY, vNZ } = computeNormalsAndAo(w, h, step, vY, vR, vG, vB, true);
  return {
    grid: { w, h, step, vY, vR, vG, vB, vNX, vNY, vNZ, cellFlags },
    cellR,
    cellG,
    cellB,
    cellFlags,
    waterY,
  };
}

/**
 * Slices a LevelGrid into indexed Uint16 chunks WITH:
 * - Vertical downward outer boundary skirts (-3.5m) on all 4 edges -> ZERO inter-chunk / inter-ring cracks!
 * - Vertical downward shoreline drop skirts (-3.5m) wherever land cells border pure-water cells -> ZERO coastal gaps!
 */
function buildRingChunks(
  ring: 1 | 2 | 3,
  grid: LevelGrid,
  cols: number,
  rows: number,
  worldSize: number,
  outChunks: DistantLodChunkMesh[]
): void {
  const { w, h, step, vY, vR, vG, vB, vNX, vNY, vNZ, cellFlags } = grid;
  const vStride = w + 1;
  const cellsPerCol = Math.ceil(w / cols);
  const cellsPerRow = Math.ceil(h / rows);
  const SKIRT_DROP = 3.5;

  for (let sz = 0; sz < rows; sz++) {
    const cz0 = sz * cellsPerRow;
    const cz1 = Math.min(h, cz0 + cellsPerRow);
    const spanZ = cz1 - cz0;
    if (spanZ <= 0) continue;

    for (let sx = 0; sx < cols; sx++) {
      const cx0 = sx * cellsPerCol;
      const cx1 = Math.min(w, cx0 + cellsPerCol);
      const spanX = cx1 - cx0;
      if (spanX <= 0) continue;

      const vw = spanX + 1;
      const vh = spanZ + 1;
      const baseVCount = vw * vh;

      const posArr: number[] = [];
      const normArr: number[] = [];
      const colArr: number[] = [];
      const idxArr: number[] = [];

      // 1. Top surface vertices
      for (let lz = 0; lz < vh; lz++) {
        const gz = cz0 + lz;
        const srcRow = gz * vStride;
        const worldZ = Math.min(worldSize, gz * step);
        for (let lx = 0; lx < vw; lx++) {
          const gx = cx0 + lx;
          const svi = srcRow + gx;
          posArr.push(Math.min(DH_SURFACE_MAX_X, gx * step), vY[svi], worldZ);
          normArr.push(vNX[svi], vNY[svi], vNZ[svi]);
          colArr.push(vR[svi], vG[svi], vB[svi], 1);
        }
      }

      // 2. Top surface quads (skipping underground cutouts & pure-water interior cells whose water mesh covers them!)
      let surfaceQuadCount = 0;
      const isSolidCell = (gx: number, gz: number): boolean => {
        if (gx < 0 || gz < 0 || gx >= w || gz >= h) return false;
        const fl = cellFlags[gz * w + gx];
        return (fl & (DH_CELL_UNDERGROUND | DH_CELL_ALL_WATER)) === 0;
      };

      for (let lz = 0; lz < spanZ; lz++) {
        const gz = cz0 + lz;
        const r0 = lz * vw;
        const r1 = (lz + 1) * vw;
        for (let lx = 0; lx < spanX; lx++) {
          const gx = cx0 + lx;
          if (!isSolidCell(gx, gz)) continue;
          const a = r0 + lx;
          const b = a + 1;
          const c = r1 + lx;
          const d = c + 1;
          idxArr.push(a, c, b, b, c, d);
          surfaceQuadCount++;
        }
      }

      if (surfaceQuadCount === 0) continue;

      let vCursor = baseVCount;

      // Helper: emits a single outward-facing vertical downward skirt quad from top edge (vA -> vB) down by SKIRT_DROP!
      const pushSkirtEdge = (vA: number, vB: number, nx: number, nz: number) => {
        if (vCursor + 4 >= 65535) return;
        const a3 = vA * 3;
        const b3 = vB * 3;
        const a4 = vA * 4;
        const b4 = vB * 4;
        const ax = posArr[a3], ay = posArr[a3 + 1], az = posArr[a3 + 2];
        const bx = posArr[b3], by = posArr[b3 + 1], bz = posArr[b3 + 2];
        const ar = colArr[a4] * 0.78, ag = colArr[a4 + 1] * 0.78, ab = colArr[a4 + 2] * 0.78;
        const br = colArr[b4] * 0.78, bg = colArr[b4 + 1] * 0.78, bb = colArr[b4 + 2] * 0.78;

        const i0 = vCursor;
        const i1 = vCursor + 1;
        const i2 = vCursor + 2;
        const i3 = vCursor + 3;
        vCursor += 4;

        posArr.push(
          ax, ay, az,
          bx, by, bz,
          ax, ay - SKIRT_DROP, az,
          bx, by - SKIRT_DROP, bz
        );
        for (let k = 0; k < 4; k++) {
          normArr.push(nx, 0.25, nz);
        }
        colArr.push(
          ar, ag, ab, 1,
          br, bg, bb, 1,
          ar * 0.72, ag * 0.72, ab * 0.72, 1,
          br * 0.72, bg * 0.72, bb * 0.72, 1
        );
        // Outward-facing CCW triangles (a -> b along edge looking from outside: topA, botA, topB; topB, botA, botB)
        idxArr.push(i0, i2, i1, i1, i2, i3);
      };

      // 3. Emit vertical -3.5m skirts along:
      //    (a) All 4 chunk outer borders (eliminates inter-chunk & inter-ring cracks 100%!)
      //    (b) Every land-to-water / land-to-void shoreline edge (eliminates coastal gaps!)
      for (let lz = 0; lz < spanZ; lz++) {
        const gz = cz0 + lz;
        const r0 = lz * vw;
        const r1 = (lz + 1) * vw;
        for (let lx = 0; lx < spanX; lx++) {
          const gx = cx0 + lx;
          if (!isSolidCell(gx, gz)) continue;
          const a = r0 + lx; // NW
          const b = a + 1;   // NE
          const c = r1 + lx; // SW
          const d = c + 1;   // SE

          // North edge (outward normal -Z): solid edge goes b -> a when facing -Z
          if (lz === 0 || !isSolidCell(gx, gz - 1)) {
            pushSkirtEdge(b, a, 0, -0.96);
          }
          // South edge (outward normal +Z): solid edge goes c -> d when facing +Z
          if (lz === spanZ - 1 || !isSolidCell(gx, gz + 1)) {
            pushSkirtEdge(c, d, 0, 0.96);
          }
          // West edge (outward normal -X): solid edge goes a -> c when facing -X
          if (lx === 0 || !isSolidCell(gx - 1, gz)) {
            pushSkirtEdge(a, c, -0.96, 0);
          }
          // East edge (outward normal +X): solid edge goes d -> b when facing +X
          if (lx === spanX - 1 || !isSolidCell(gx + 1, gz)) {
            pushSkirtEdge(d, b, 0.96, 0);
          }
        }
      }

      outChunks.push({
        ring,
        sx,
        sz,
        minX: Math.min(DH_SURFACE_MAX_X, cx0 * step),
        maxX: Math.min(DH_SURFACE_MAX_X, cx1 * step),
        minZ: Math.min(worldSize, cz0 * step),
        maxZ: Math.min(worldSize, cz1 * step),
        pos: new Float32Array(posArr),
        norm: new Float32Array(normArr),
        col: new Float32Array(colArr),
        idx: new Uint16Array(idxArr),
      });
    }
  }
}

/**
 * Builds the separate glistening Distant Water layer (strictly 1 mesh = 1 DC total!):
 * - Smooth per-vertex interpolated coastal `vShore` matching near `terrainChunk.worker.ts` 1:1
 *   (ZERO blocky 2x2 turquoise coastal shelf stair-stepping!)
 * - 2-pass water-only estuary color diffusion so River Lum blends smoothly into Lumbridge/Al Kharid Sea
 * - Adaptive resolution: 1x1 (2m) smooth interpolated quads along coasts/rivers/estuaries, greedy up to
 *   24x24 (48m) quads in uniform deep ocean
 * - Endless outer ocean apron extending out to [-720..1536] x [-720..1744] (+16 verts, 0 extra DC!) so
 *   640m–960m horizons gaze across endless sea!
 */
function buildDistantWaterMeshes(
  job: DistantHorizonsBuildJob,
  baseFlags: Uint8Array
): DistantWaterMesh[] {
  const { baseW, baseH, worldSize, waterY } = job;
  const count = baseW * baseH;

  // 1. 2-pass chamfer distance from land (0 = land, 1 = mixed coast, 2..12 = offshore depth)
  const shoreDist = new Uint8Array(count);
  const hasWater = new Uint8Array(count);
  const cR = new Float32Array(count);
  const cG = new Float32Array(count);
  const cB = new Float32Array(count);
  const cMurky = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const fl = baseFlags[i];
    if ((fl & DH_CELL_UNDERGROUND) !== 0 || (fl & DH_CELL_HAS_WATER) === 0) {
      shoreDist[i] = 0;
      continue;
    }
    hasWater[i] = 1;
    shoreDist[i] = (fl & DH_CELL_ALL_WATER) === 0 ? 1 : 12;
  }

  for (let z = 0; z < baseH; z++) {
    const row = z * baseW;
    for (let x = 0; x < baseW; x++) {
      const i = row + x;
      let d = shoreDist[i];
      if (d === 0) continue;
      if (x > 0 && shoreDist[i - 1] + 1 < d) d = shoreDist[i - 1] + 1;
      if (z > 0 && shoreDist[i - baseW] + 1 < d) d = shoreDist[i - baseW] + 1;
      shoreDist[i] = d;
    }
  }
  for (let z = baseH - 1; z >= 0; z--) {
    const row = z * baseW;
    for (let x = baseW - 1; x >= 0; x--) {
      const i = row + x;
      let d = shoreDist[i];
      if (d <= 1) continue;
      if (x + 1 < baseW && shoreDist[i + 1] + 1 < d) d = shoreDist[i + 1] + 1;
      if (z + 1 < baseH && shoreDist[i + baseW] + 1 < d) d = shoreDist[i + baseW] + 1;
      shoreDist[i] = d;
    }
  }

  // 2. Seed exact near-matched linear water colors per cell (1:1 w/ terrainChunk.worker.ts!)
  for (let i = 0; i < count; i++) {
    if (hasWater[i] === 0) continue;
    const fl = baseFlags[i];
    if ((fl & DH_CELL_SWAMP_WATER) !== 0) {
      cR[i] = WATER_SWAMP_LIN[0];
      cG[i] = WATER_SWAMP_LIN[1];
      cB[i] = WATER_SWAMP_LIN[2];
      cMurky[i] = 1.0;
    } else if ((fl & DH_CELL_OCEAN) !== 0) {
      // Exact WATER_OCEAN match near coast (sd <= 8); very subtle deep-sea depth darkening far offshore!
      const deepT = shoreDist[i] > 8 ? Math.min(1, (shoreDist[i] - 8) / 4) : 0;
      cR[i] = WATER_MID_OCEAN_LIN[0] + (WATER_DEEP_OCEAN_LIN[0] - WATER_MID_OCEAN_LIN[0]) * deepT;
      cG[i] = WATER_MID_OCEAN_LIN[1] + (WATER_DEEP_OCEAN_LIN[1] - WATER_MID_OCEAN_LIN[1]) * deepT;
      cB[i] = WATER_MID_OCEAN_LIN[2] + (WATER_DEEP_OCEAN_LIN[2] - WATER_MID_OCEAN_LIN[2]) * deepT;
      cMurky[i] = 0.0;
    } else {
      cR[i] = WATER_RIVER_LIN[0];
      cG[i] = WATER_RIVER_LIN[1];
      cB[i] = WATER_RIVER_LIN[2];
      cMurky[i] = 0.0;
    }
  }

  // 3. 2-pass water-only diffusion smoothing across river/ocean/swamp estuary transitions (ZERO sharp river-mouth seam!)
  let srcR = cR;
  let srcG = cG;
  let srcB = cB;
  let srcM = cMurky;
  let dstR = new Float32Array(count);
  let dstG = new Float32Array(count);
  let dstB = new Float32Array(count);
  let dstM = new Float32Array(count);

  for (let pass = 0; pass < 2; pass++) {
    for (let z = 0; z < baseH; z++) {
      const row = z * baseW;
      for (let x = 0; x < baseW; x++) {
        const i = row + x;
        if (hasWater[i] === 0) continue;
        let rSum = srcR[i] * 2;
        let gSum = srcG[i] * 2;
        let bSum = srcB[i] * 2;
        let mSum = srcM[i] * 2;
        let wSum = 2;
        if (x > 0 && hasWater[i - 1] !== 0) {
          rSum += srcR[i - 1]; gSum += srcG[i - 1]; bSum += srcB[i - 1]; mSum += srcM[i - 1]; wSum++;
        }
        if (x + 1 < baseW && hasWater[i + 1] !== 0) {
          rSum += srcR[i + 1]; gSum += srcG[i + 1]; bSum += srcB[i + 1]; mSum += srcM[i + 1]; wSum++;
        }
        if (z > 0 && hasWater[i - baseW] !== 0) {
          rSum += srcR[i - baseW]; gSum += srcG[i - baseW]; bSum += srcB[i - baseW]; mSum += srcM[i - baseW]; wSum++;
        }
        if (z + 1 < baseH && hasWater[i + baseW] !== 0) {
          rSum += srcR[i + baseW]; gSum += srcG[i + baseW]; bSum += srcB[i + baseW]; mSum += srcM[i + baseW]; wSum++;
        }
        const inv = 1 / wSum;
        dstR[i] = rSum * inv;
        dstG[i] = gSum * inv;
        dstB[i] = bSum * inv;
        dstM[i] = mSum * inv;
      }
    }
    const tR = srcR; srcR = dstR; dstR = tR;
    const tG = srcG; srcG = dstG; dstG = tG;
    const tB = srcB; srcB = dstB; dstB = tB;
    const tM = srcM; srcM = dstM; dstM = tM;
  }

  // 4. Build smooth per-vertex coastal attributes on the (baseW+1) x (baseH+1) vertex grid!
  //    Matches near terrainChunk.worker.ts `isDryCorner` (shore > 0 ONLY at vertices touching dry/mixed coast!)
  const vStride = baseW + 1;
  const vCount = vStride * (baseH + 1);
  const vShore = new Float32Array(vCount);
  const vMurky = new Float32Array(vCount);
  const vR = new Float32Array(vCount);
  const vG = new Float32Array(vCount);
  const vB = new Float32Array(vCount);
  const vY = new Float32Array(vCount);

  for (let vz = 0; vz <= baseH; vz++) {
    const dRow = vz * vStride;
    for (let vx = 0; vx <= baseW; vx++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let mSum = 0;
      let ySum = 0;
      let wCnt = 0;
      let dryWeight = 0;
      let totalN = 0;

      for (let oz = -1; oz <= 0; oz++) {
        const cz = vz + oz;
        if (cz < 0 || cz >= baseH) continue;
        const cRow = cz * baseW;
        for (let ox = -1; ox <= 0; ox++) {
          const cx = vx + ox;
          if (cx < 0 || cx >= baseW) continue;
          const ci = cRow + cx;
          const fl = baseFlags[ci];
          if ((fl & DH_CELL_UNDERGROUND) !== 0) continue;
          totalN++;
          if (hasWater[ci] === 0) {
            dryWeight += 1.0;
          } else {
            if ((fl & DH_CELL_ALL_WATER) === 0) dryWeight += 0.55;
            rSum += srcR[ci];
            gSum += srcG[ci];
            bSum += srcB[ci];
            mSum += srcM[ci];
            ySum += waterY[ci];
            wCnt++;
          }
        }
      }

      const vi = dRow + vx;
      if (wCnt > 0) {
        const inv = 1 / wCnt;
        vR[vi] = rSum * inv;
        vG[vi] = gSum * inv;
        vB[vi] = bSum * inv;
        vMurky[vi] = mSum * inv;
        vY[vi] = ySum * inv;
        const dryFrac = totalN > 0 ? dryWeight / totalN : 0;
        // Tight coastal shore gradient (0.0 in open sea -> smooth 0.25..0.92 right along actual shoreline!)
        vShore[vi] = dryFrac <= 0.001 ? 0.0 : Math.min(0.92, Math.pow(dryFrac, 0.85) * 0.92);
      } else {
        vR[vi] = WATER_MID_OCEAN_LIN[0];
        vG[vi] = WATER_MID_OCEAN_LIN[1];
        vB[vi] = WATER_MID_OCEAN_LIN[2];
        vMurky[vi] = 0;
        vY[vi] = -0.18;
        vShore[vi] = 0;
      }
    }
  }

  // 5. Adaptive greedy 2D meshing:
  //    - Uniform open ocean/river/swamp cells (all 4 corners vShore===0 and matching quantized color & Y)
  //      coalesce up to 24x24 cells (48x48m) -> ultra-compact!
  //    - Coastal / mixed / estuary cells emit crisp smooth-interpolated 1x1 quads (2x2m) with per-vertex colors & shore!
  const cellKey = new Int32Array(count); // > 0 = mergeable uniform bucket, -1 = fine 1x1 smooth quad, 0 = no water
  for (let cz = 0; cz < baseH; cz++) {
    const row = cz * baseW;
    const vr0 = cz * vStride;
    const vr1 = (cz + 1) * vStride;
    for (let cx = 0; cx < baseW; cx++) {
      const ci = row + cx;
      if (hasWater[ci] === 0) continue;
      const a = vr0 + cx;
      const b = a + 1;
      const c = vr1 + cx;
      const d = c + 1;
      const isMixed = (baseFlags[ci] & DH_CELL_ALL_WATER) === 0;
      const anyShore = vShore[a] > 0.005 || vShore[b] > 0.005 || vShore[c] > 0.005 || vShore[d] > 0.005;
      const cDiff =
        Math.abs(vR[a] - vR[b]) +
        Math.abs(vR[a] - vR[c]) +
        Math.abs(vR[a] - vR[d]) +
        Math.abs(vB[a] - vB[b]) +
        Math.abs(vB[a] - vB[c]) +
        Math.abs(vB[a] - vB[d]) +
        Math.abs(vMurky[a] - vMurky[d]);
      const yDiff =
        Math.abs(vY[a] - vY[b]) + Math.abs(vY[a] - vY[c]) + Math.abs(vY[a] - vY[d]);

      if (isMixed || anyShore || cDiff > 0.015 || yDiff > 0.03) {
        cellKey[ci] = -1;
      } else {
        const rQ = Math.round(vR[a] * 63) & 63;
        const gQ = Math.round(vG[a] * 63) & 63;
        const bQ = Math.round(vB[a] * 63) & 63;
        const mQ = vMurky[a] > 0.5 ? 1 : 0;
        const yQ = Math.round((vY[a] + 20) * 20) & 0x3ff;
        cellKey[ci] = 1 | (rQ << 1) | (gQ << 7) | (bQ << 13) | (mQ << 19) | (yQ << 20);
      }
    }
  }

  const visited = new Uint8Array(count);
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  for (let cz = 0; cz < baseH; cz++) {
    const row = cz * baseW;
    for (let cx = 0; cx < baseW; cx++) {
      const ci = row + cx;
      const key = cellKey[ci];
      if (key === 0 || visited[ci] !== 0) continue;

      if (key === -1) {
        // Smooth per-vertex interpolated 1x1 (2x2m) coastal/river/estuary quad!
        visited[ci] = 1;
        const a = cz * vStride + cx;
        const b = a + 1;
        const c = a + vStride;
        const d = c + 1;
        const isMixed = (baseFlags[ci] & DH_CELL_ALL_WATER) === 0;
        const pad = isMixed ? 0.26 : 0.02;
        const wx0 = Math.max(0, cx * DH_BASE_STEP - pad);
        const wx1 = Math.min(DH_SURFACE_MAX_X, (cx + 1) * DH_BASE_STEP + pad);
        const wz0 = Math.max(0, cz * DH_BASE_STEP - pad);
        const wz1 = Math.min(worldSize, (cz + 1) * DH_BASE_STEP + pad);

        pos.push(
          wx0, vY[a], wz0,
          wx1, vY[b], wz0,
          wx0, vY[c], wz1,
          wx1, vY[d], wz1
        );
        norm.push(
          vShore[a], 1, vMurky[a],
          vShore[b], 1, vMurky[b],
          vShore[c], 1, vMurky[c],
          vShore[d], 1, vMurky[d]
        );
        col.push(
          vR[a], vG[a], vB[a], 1,
          vR[b], vG[b], vB[b], 1,
          vR[c], vG[c], vB[c], 1,
          vR[d], vG[d], vB[d], 1
        );
        idx.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
        vBase += 4;
        continue;
      }

      // Greedy 2D rectangle expansion in uniform open water (capped 24x24 cells = 48x48m)
      const maxW = Math.min(24, baseW - cx);
      let runW = 1;
      while (runW < maxW) {
        const ni = ci + runW;
        if (visited[ni] !== 0 || cellKey[ni] !== key) break;
        runW++;
      }

      const maxH = Math.min(24, baseH - cz);
      let runH = 1;
      while (runH < maxH) {
        const nextRow = (cz + runH) * baseW + cx;
        let rowOk = true;
        for (let dx = 0; dx < runW; dx++) {
          if (visited[nextRow + dx] !== 0 || cellKey[nextRow + dx] !== key) {
            rowOk = false;
            break;
          }
        }
        if (!rowOk) break;
        runH++;
      }

      for (let dz = 0; dz < runH; dz++) {
        const vRow = (cz + dz) * baseW + cx;
        for (let dx = 0; dx < runW; dx++) visited[vRow + dx] = 1;
      }

      const a = cz * vStride + cx;
      const b = cz * vStride + (cx + runW);
      const c = (cz + runH) * vStride + cx;
      const d = (cz + runH) * vStride + (cx + runW);
      const wx0 = Math.max(0, cx * DH_BASE_STEP - 0.02);
      const wx1 = Math.min(DH_SURFACE_MAX_X, (cx + runW) * DH_BASE_STEP + 0.02);
      const wz0 = Math.max(0, cz * DH_BASE_STEP - 0.02);
      const wz1 = Math.min(worldSize, (cz + runH) * DH_BASE_STEP + 0.02);
      const wy = vY[a];

      pos.push(
        wx0, wy, wz0,
        wx1, wy, wz0,
        wx0, wy, wz1,
        wx1, wy, wz1
      );
      norm.push(
        vShore[a], 1, vMurky[a],
        vShore[b], 1, vMurky[b],
        vShore[c], 1, vMurky[c],
        vShore[d], 1, vMurky[d]
      );
      col.push(
        vR[a], vG[a], vB[a], 1,
        vR[b], vG[b], vB[b], 1,
        vR[c], vG[c], vB[c], 1,
        vR[d], vG[d], vB[d], 1
      );
      idx.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
      vBase += 4;
    }
  }

  // 6. Append endless outer ocean apron quads extending to [-720..1536] x [-720..1744] (+16 verts, 0 extra DC!)
  //    Guarantees 640m–960m horizons gaze seamlessly across endless ocean in all 4 directions!
  const APRON_PAD = 720;
  const apronY = -0.18;
  const apronR = WATER_DEEP_OCEAN_LIN[0];
  const apronG = WATER_DEEP_OCEAN_LIN[1];
  const apronB = WATER_DEEP_OCEAN_LIN[2];
  const pushApronQuad = (x0: number, x1: number, z0: number, z1: number) => {
    pos.push(x0, apronY, z0, x1, apronY, z0, x0, apronY, z1, x1, apronY, z1);
    for (let k = 0; k < 4; k++) {
      norm.push(0, 1, 0);
      col.push(apronR, apronG, apronB, 1);
    }
    idx.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
    vBase += 4;
  };
  // North strip, South strip, West flank, East flank (outside x < 816 surface continent!)
  pushApronQuad(-APRON_PAD, DH_SURFACE_MAX_X + APRON_PAD, -APRON_PAD, 0);
  pushApronQuad(-APRON_PAD, DH_SURFACE_MAX_X + APRON_PAD, worldSize, worldSize + APRON_PAD);
  pushApronQuad(-APRON_PAD, 0, 0, worldSize);
  pushApronQuad(DH_SURFACE_MAX_X, DH_SURFACE_MAX_X + APRON_PAD, 0, worldSize);

  if (idx.length === 0) return [];
  return [
    {
      sx: 0,
      sz: 0,
      minX: -APRON_PAD,
      maxX: DH_SURFACE_MAX_X + APRON_PAD,
      minZ: -APRON_PAD,
      maxZ: worldSize + APRON_PAD,
      pos: new Float32Array(pos),
      norm: new Float32Array(norm),
      col: new Float32Array(col),
      idx: vBase > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    },
  ];
}

/**
 * Emits rich multi-part landmark silhouettes (castles w/ 4 corner turrets & keep spire, churches w/ steeples,
 * windmills w/ crossed sails, watchtowers, Grand Exchange rotunda) + city perimeter wall runs & bridges!
 */
function buildDistantArchitectureProxies(
  buildings: Float32Array,
  wallSegments: Float32Array
): Float32Array {
  const bCount = Math.floor(buildings.length / DH_BLDG_INPUT_STRIDE);
  const out: number[] = [];
  const wallRgb: [number, number, number] = [0.7, 0.7, 0.7];
  const roofRgb: [number, number, number] = [0.4, 0.4, 0.4];

  const pushBox = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number
  ) => {
    out.push(cx, cy, cz, sx, sy, sz, r, g, b, 0);
  };

  const pushRoof = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number
  ) => {
    out.push(cx, cy, cz, sx, sy, sz, r, g, b, 1);
  };

  for (let i = 0; i < bCount; i++) {
    const o = i * DH_BLDG_INPUT_STRIDE;
    const minX = buildings[o];
    const maxX = buildings[o + 1];
    const minZ = buildings[o + 2];
    const maxZ = buildings[o + 3];
    const baseY = buildings[o + 4];
    const wallH = buildings[o + 5];
    const roofH = buildings[o + 6];
    const wallPack = buildings[o + 7];
    const roofPack = buildings[o + 8];
    const roofKind = buildings[o + 9]; // 0=none, 1=flat/battlement, 2=pitched/gable/hip/conical
    const landmark = buildings[o + 10];

    const sx = Math.max(2.0, maxX - minX);
    const sz = Math.max(2.0, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    unpackRgbLin(wallPack, wallRgb);
    unpackRgbLin(roofPack, roofRgb);

    // Anchor wall base -0.6m into sloped ground so silhouettes NEVER float on distant hills
    const embedH = wallH + 0.65;

    if (landmark === DH_BLDG_COURTYARD) {
      // Hollow 4-wing walled courtyard fortress (Varrock Palace, Black Knights' Fortress, Warriors' Guild, Citharede Abbey!)
      // Eliminates giant flat-topped grey monolith slabs in favor of crisp architectural wings & battlements!
      const wingT = Math.max(3.6, Math.min(6.0, Math.min(sx, sz) * 0.24));
      const innerSz = Math.max(2.0, sz - wingT * 2);
      const wingY = baseY + wallH * 0.5 - 0.325;
      const rimR = wallRgb[0] * 0.88;
      const rimG = wallRgb[1] * 0.88;
      const rimB = wallRgb[2] * 0.88;
      const pitched = roofKind === 2;
      const wRoofH = pitched ? Math.max(1.6, Math.min(2.8, wingT * 0.45)) : 0.65;

      // North & South wings spanning full width
      const wings: Array<[number, number, number, number]> = [
        [cx, minZ + wingT * 0.5, sx, wingT],
        [cx, maxZ - wingT * 0.5, sx, wingT],
        [minX + wingT * 0.5, cz, wingT, innerSz],
        [maxX - wingT * 0.5, cz, wingT, innerSz],
      ];
      for (let wIdx = 0; wIdx < 4; wIdx++) {
        const [wx, wz, wsx, wsz] = wings[wIdx];
        pushBox(wx, wingY, wz, wsx, embedH, wsz, wallRgb[0], wallRgb[1], wallRgb[2]);
        if (pitched) {
          pushRoof(wx, baseY + wallH + wRoofH * 0.5, wz, wsx + 0.7, wRoofH, wsz + 0.7, roofRgb[0], roofRgb[1], roofRgb[2]);
        } else {
          pushBox(wx, baseY + wallH + 0.34, wz, wsx + 0.36, 0.68, wsz + 0.36, rimR, rimG, rimB);
        }
      }

      // Central grand throne / keep hall rising slightly inside the courtyard
      const hallW = Math.max(4.5, Math.min(sx * 0.42, 11.0));
      const hallD = Math.max(4.5, Math.min(sz * 0.34, 9.5));
      const hallH = wallH + 1.8;
      pushBox(cx, baseY + hallH * 0.5 - 0.3, minZ + wingT + hallD * 0.35, hallW, hallH + 0.6, hallD, wallRgb[0] * 1.03, wallRgb[1] * 1.03, wallRgb[2] * 1.03);
      pushRoof(cx, baseY + hallH + 1.45, minZ + wingT + hallD * 0.35, hallW + 0.9, 2.9, hallD + 0.9, roofRgb[0], roofRgb[1], roofRgb[2]);

      // Emit 4 crenellated corner turrets when no explicit towers were packed (`roofKind !== 3`)
      if (roofKind !== 3) {
        const tw = Math.max(2.6, Math.min(4.4, wingT * 0.85));
        const th = wallH + Math.max(2.2, Math.min(3.8, wallH * 0.32));
        const ox = Math.max(1.0, sx * 0.5 - tw * 0.35);
        const oz = Math.max(1.0, sz * 0.5 - tw * 0.35);
        const corners: [number, number][] = [
          [-ox, -oz],
          [ox, -oz],
          [-ox, oz],
          [ox, oz],
        ];
        for (let c = 0; c < 4; c++) {
          const tx = cx + corners[c][0];
          const tz = cz + corners[c][1];
          pushBox(tx, baseY + th * 0.5 - 0.3, tz, tw, th + 0.6, tw, wallRgb[0] * 1.04, wallRgb[1] * 1.04, wallRgb[2] * 1.04);
          pushBox(tx, baseY + th + 0.32, tz, tw + 0.42, 0.64, tw + 0.42, rimR, rimG, rimB);
        }
      }
      continue;
    }

    pushBox(cx, baseY + wallH * 0.5 - 0.325, cz, sx, embedH, sz, wallRgb[0], wallRgb[1], wallRgb[2]);

    if (landmark === DH_BLDG_CASTLE) {
      // Crenellated parapet rim around main keep
      const rimRgbR = wallRgb[0] * 0.88;
      const rimRgbG = wallRgb[1] * 0.88;
      const rimRgbB = wallRgb[2] * 0.88;
      pushBox(cx, baseY + wallH + 0.35, cz, sx + 0.4, 0.72, sz + 0.4, rimRgbR, rimRgbG, rimRgbB);

      // 4 Iconic Crenellated Corner Turrets!
      const tw = Math.max(2.4, Math.min(4.6, Math.min(sx, sz) * 0.24));
      const th = wallH + Math.max(2.4, Math.min(4.2, wallH * 0.36));
      const offX = Math.max(0.8, sx * 0.5 - tw * 0.32);
      const offZ = Math.max(0.8, sz * 0.5 - tw * 0.32);
      const corners: [number, number][] = [
        [-offX, -offZ],
        [offX, -offZ],
        [-offX, offZ],
        [offX, offZ],
      ];
      for (let c = 0; c < 4; c++) {
        const tx = cx + corners[c][0];
        const tz = cz + corners[c][1];
        pushBox(tx, baseY + th * 0.5 - 0.3, tz, tw, th + 0.6, tw, wallRgb[0] * 1.04, wallRgb[1] * 1.04, wallRgb[2] * 1.04);
        // Battlement crown cap on each turret
        pushBox(tx, baseY + th + 0.32, tz, tw + 0.45, 0.65, tw + 0.45, rimRgbR, rimRgbG, rimRgbB);
      }

      // Grand central keep watchtower for large multi-story castles (Lumbridge, Falador, Varrock Palace!)
      if (Math.min(sx, sz) >= 12 && wallH >= 7.0) {
        const kw = Math.min(sx, sz) * 0.44;
        const kh = 3.4;
        pushBox(cx, baseY + wallH + kh * 0.5, cz, kw, kh, kw, wallRgb[0] * 1.05, wallRgb[1] * 1.05, wallRgb[2] * 1.05);
        pushRoof(cx, baseY + wallH + kh + 1.35, cz, kw + 0.85, 2.7, kw + 0.85, roofRgb[0], roofRgb[1], roofRgb[2]);
      }
      continue;
    }

    if (landmark === DH_BLDG_TOWER) {
      // Wizards' Tower / Dark Wizards' Tower: stepped upper drum + overhanging battlement crown + spire
      const upperW = Math.min(sx, sz) * 0.72;
      const upperH = 2.6;
      pushBox(cx, baseY + wallH + upperH * 0.5, cz, upperW, upperH, upperW, wallRgb[0] * 1.04, wallRgb[1] * 1.04, wallRgb[2] * 1.04);
      pushBox(cx, baseY + wallH + upperH + 0.35, cz, upperW + 0.7, 0.7, upperW + 0.7, wallRgb[0] * 0.86, wallRgb[1] * 0.86, wallRgb[2] * 0.86);
      pushRoof(cx, baseY + wallH + upperH + 2.0, cz, upperW + 0.5, 2.8, upperW + 0.5, roofRgb[0], roofRgb[1], roofRgb[2]);
      continue;
    }

    if (landmark === DH_BLDG_WINDMILL) {
      // Mill Lane Mill: conical roof cap + iconic dark-timber crossed windmill sails!
      const capH = Math.max(2.2, roofH);
      pushRoof(cx, baseY + wallH + capH * 0.5, cz, sx + 0.85, capH, sz + 0.85, roofRgb[0], roofRgb[1], roofRgb[2]);
      const sailY = baseY + wallH * 0.78;
      const sailZ = maxZ + 0.45;
      pushBox(cx, sailY, sailZ, 0.55, sx * 1.35, 0.28, 0.24, 0.16, 0.08);
      pushBox(cx, sailY, sailZ, sx * 1.35, 0.55, 0.28, 0.24, 0.16, 0.08);
      continue;
    }

    if (landmark === DH_BLDG_CHURCH) {
      // Nave pitched roof + tall bell-tower steeple with pointed spire!
      const rH = Math.max(1.8, roofH);
      pushRoof(cx, baseY + wallH + rH * 0.5, cz, sx + 0.9, rH, sz + 0.9, roofRgb[0], roofRgb[1], roofRgb[2]);
      const stW = Math.max(2.6, Math.min(4.2, Math.min(sx, sz) * 0.34));
      const stH = wallH + 4.4;
      const stX = minX + stW * 0.55;
      pushBox(stX, baseY + stH * 0.5 - 0.2, cz, stW, stH + 0.4, stW, wallRgb[0] * 1.03, wallRgb[1] * 1.03, wallRgb[2] * 1.03);
      pushRoof(stX, baseY + stH + 1.85, cz, stW + 0.65, 3.7, stW + 0.65, roofRgb[0] * 0.92, roofRgb[1] * 0.92, roofRgb[2] * 0.92);
      continue;
    }

    if (landmark === DH_BLDG_GRAND_EXCHANGE) {
      // Marble pavilion canopy + 4 grand pillars + warm gold/slate dome
      pushBox(cx, baseY + wallH + 0.45, cz, sx + 0.9, 0.9, sz + 0.9, 0.78, 0.75, 0.68);
      pushRoof(cx, baseY + wallH + 2.4, cz, sx * 0.72, 3.1, sz * 0.72, 0.72, 0.56, 0.2);
      continue;
    }

    // Standard buildings: crisp roof overhang with dark recessed eave shadow band
    if (roofKind > 0 && roofH > 0.2) {
      if (roofKind === 1) {
        pushBox(cx, baseY + wallH + roofH * 0.5, cz, sx + 0.42, roofH, sz + 0.42, roofRgb[0], roofRgb[1], roofRgb[2]);
      } else {
        pushRoof(cx, baseY + wallH + roofH * 0.5, cz, sx + 0.92, roofH, sz + 0.92, roofRgb[0], roofRgb[1], roofRgb[2]);
      }
    }
  }

  // Append merged exterior city walls (Falador white walls, Varrock grey walls, Al Kharid sandstone) & stone bridges!
  const wCount = Math.floor(wallSegments.length / DH_WALL_INPUT_STRIDE);
  for (let i = 0; i < wCount; i++) {
    const o = i * DH_WALL_INPUT_STRIDE;
    unpackRgbLin(wallSegments[o + 6], wallRgb);
    pushBox(
      wallSegments[o],
      wallSegments[o + 1],
      wallSegments[o + 2],
      wallSegments[o + 3],
      wallSegments[o + 4],
      wallSegments[o + 5],
      wallRgb[0],
      wallRgb[1],
      wallRgb[2]
    );
  }

  return new Float32Array(out);
}

/**
 * Two-tier species-aware woodland canopy clustering:
 * - Tier 0 (Near Ring 50..158m): crisp 6x6-tile clusters separating deciduous vs pine/conifer species!
 * - Tier 1 (Mid/Far Ring 152..380m): sweeping 11x11-tile woodland clusters for dense horizon forests!
 */
function buildDistantForestClusters(trees: Float32Array): Float32Array {
  const tCount = Math.floor(trees.length / DH_TREE_INPUT_STRIDE);
  const out: number[] = [];

  const emitTier = (cellSize: number, tier: 0 | 1) => {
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
        isConifer: number;
      }
    >();

    for (let i = 0; i < tCount; i++) {
      const o = i * DH_TREE_INPUT_STRIDE;
      const tx = trees[o];
      const ty = trees[o + 1];
      const tz = trees[o + 2];
      const rad = trees[o + 3];
      const cr = trees[o + 4];
      const cg = trees[o + 5];
      const cb = trees[o + 6];
      const isConifer = trees[o + 7] > 0.5 ? 1 : 0;

      const gx = Math.floor(tx / cellSize);
      const gz = Math.floor(tz / cellSize);
      const key = (((gz << 10) | gx) << 1) | isConifer;
      let c = clusterMap.get(key);
      if (!c) {
        c = { sumX: 0, sumY: 0, sumZ: 0, sumR: 0, sumG: 0, sumB: 0, maxRad: 0, cnt: 0, isConifer };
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

    for (const c of clusterMap.values()) {
      const inv = 1 / c.cnt;
      const cx = c.sumX * inv;
      const cy = c.sumY * inv;
      const cz = c.sumZ * inv;
      const crowdCap = tier === 0 ? 1.55 : 2.15;
      const crowdGain = tier === 0 ? 0.28 : 0.42;
      const crowdBoost = Math.min(crowdCap, 1.0 + Math.sqrt(c.cnt - 1) * crowdGain);
      const scaleXZ = c.maxRad * crowdBoost;
      const baseH = c.isConifer ? 3.9 + c.maxRad * 0.72 : 2.9 + c.maxRad * 0.62;
      const scaleY = baseH * Math.min(1.36, 1.0 + (c.cnt - 1) * 0.07);
      out.push(
        cx,
        cy - 0.3,
        cz,
        scaleXZ,
        scaleY,
        c.sumR * inv,
        c.sumG * inv,
        c.sumB * inv,
        c.isConifer,
        tier
      );
    }
  };

  emitTier(6, 0);
  emitTier(11, 1);
  return new Float32Array(out);
}

export function buildDistantHorizonsLod(job: DistantHorizonsBuildJob): DistantHorizonsBuildResult {
  // 1. Build 3-level hierarchical QuadTree/Clipmap grids (2x2 -> 4x4 -> 8x8)
  const lvl1 = buildBaseLevelGrid(job);
  const lvl2 = downsampleLevel(
    job.baseW,
    job.baseH,
    DH_BASE_STEP,
    lvl1.grid.vY,
    lvl1.cellR,
    lvl1.cellG,
    lvl1.cellB,
    lvl1.cellFlags,
    job.waterY
  );
  const lvl3 = downsampleLevel(
    lvl2.grid.w,
    lvl2.grid.h,
    lvl2.grid.step,
    lvl2.grid.vY,
    lvl2.cellR,
    lvl2.cellG,
    lvl2.cellB,
    lvl2.cellFlags,
    lvl2.waterY
  );

  // 2. Emit spatial Uint16 chunks with -3.5m vertical boundary & shoreline skirts!
  //    Ring 1 (2x2, 46..148m): 4x4 chunks (204m x 256m, <= 18K verts -> tight triangle count < 480K & <= 3 DC!)
  //    Ring 2 (4x4, 138..280m): 1x2 halves (816m x 512m, <= 34K verts -> strictly <= 2 visible DC!)
  //    Ring 3 (8x8, 268..480m): 1x1 full continent (<= 18K verts -> strictly 1 DC!)
  //    Combined with 1 Water DC + <=2 Bldg DC + <=2 Forest DC = STRICTLY <= 11 DC MATHEMATICAL CEILING!
  const terrainChunks: DistantLodChunkMesh[] = [];
  buildRingChunks(1, lvl1.grid, 4, 4, job.worldSize, terrainChunks);
  buildRingChunks(2, lvl2.grid, 1, 2, job.worldSize, terrainChunks);
  buildRingChunks(3, lvl3.grid, 1, 1, job.worldSize, terrainChunks);

  // 3. Separate glistening distant water layer (2x2 rivers/moats/coasts + 8x8 deep oceans -> 1-2 DC!)
  const waterMeshes = buildDistantWaterMeshes(job, lvl1.cellFlags);

  // 4. Multi-part distant landmark buildings + city perimeter walls + stone bridges (<= 2 BatchedMesh3D DC!)
  const buildingProxies = buildDistantArchitectureProxies(job.buildings, job.wallSegments);

  // 5. Two-tier species-colored woodland canopies (deciduous + conical pine -> <= 2 BatchedMesh3D DC!)
  const forestClusters = buildDistantForestClusters(job.trees);

  return {
    terrainChunks,
    waterMeshes,
    buildingProxies,
    forestClusters,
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
    if (!job || !job.heights || !job.cellPacked) return;
    const res = buildDistantHorizonsLod(job);
    const transfers: Transferable[] = [res.buildingProxies.buffer, res.forestClusters.buffer];
    for (let i = 0; i < res.terrainChunks.length; i++) {
      const ch = res.terrainChunks[i];
      transfers.push(ch.pos.buffer, ch.norm.buffer, ch.col.buffer, ch.idx.buffer);
    }
    for (let i = 0; i < res.waterMeshes.length; i++) {
      const wm = res.waterMeshes[i];
      transfers.push(wm.pos.buffer, wm.norm.buffer, wm.col.buffer, wm.idx.buffer);
    }
    workerScope.postMessage(res, transfers);
  };
}
