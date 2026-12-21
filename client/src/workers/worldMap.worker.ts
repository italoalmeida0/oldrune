// Dedicated Web Worker #1 — Off-Main-Thread WorldMap Generation & 3-Plane Minimap RGBA Baker
// Runs buildWorldMap() + 3x 1024x1024 Minimap RGBA pixel baking 100% OFF the main thread and
// transfers all ~53 MB of TypedArray buffers ZERO-COPY (Transferable) back to main.ts!

import {
  BridgeSpanDef,
  BuildingMeta,
  OVERLAY_COLORS,
  PLANES,
  PlaneTransitionDef,
  RegionLabelDef,
  TileOverlay,
  TileOverlayId,
  TileUnderlayId,
  UNDERLAY_COLORS,
  WORLD_SIZE,
  WallEdgeDef,
  WorldGroundSpawn,
  WorldObjectDef,
} from '../../../shared/types.js';
import { buildWorldMap, getTileIndex, WorldMapData } from '../../../shared/worldMap.js';

export interface WorldMapTransferPayload {
  size: number;
  planes: number;
  heights: Float32Array;
  waterHeights: Float32Array;
  underlays: Uint8Array;
  overlays: Uint8Array;
  overlayShapes: Uint8Array;
  overlayRotations: Uint8Array;
  buildingIds: Uint16Array;
  bridgeTiles: Uint8Array;
  collision: Uint32Array;
  buildings: BuildingMeta[];
  bridges: BridgeSpanDef[];
  walls: WallEdgeDef[];
  objects: WorldObjectDef[];
  transitions: PlaneTransitionDef[];
  groundSpawns: WorldGroundSpawn[];
  undergroundRects: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[];
  regionLabels: readonly RegionLabelDef[];
}

export interface WorldMapWorkerResponse {
  ok: true;
  map: WorldMapTransferPayload;
  minimapRgba: [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
  buildMs: number;
  bakeMs: number;
}

export interface WorldMapWorkerError {
  ok: false;
  error: string;
}

export type WorldMapWorkerMessage = WorldMapWorkerResponse | WorldMapWorkerError;

function hexToAbgr32(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const v = parseInt(clean, 16);
  const r = (v >> 16) & 0xff;
  const g = (v >> 8) & 0xff;
  const b = v & 0xff;
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function buildAbgrTable(colors: Record<number, string>, fallbackHex: string): Uint32Array {
  const lut = new Uint32Array(256);
  const fb = hexToAbgr32(fallbackHex);
  lut.fill(fb);
  for (const [k, hex] of Object.entries(colors)) {
    const idx = Number(k);
    if (idx >= 0 && idx < 256) lut[idx] = hexToAbgr32(hex);
  }
  return lut;
}

function fillPixel(px32: Uint32Array, w: number, h: number, x: number, y: number, col32: number): void {
  if (x >= 0 && x < w && y >= 0 && y < h) {
    px32[y * w + x] = col32;
  }
}

function fillRectPx(
  px32: Uint32Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  col32: number
): void {
  const minX = Math.max(0, x0 | 0);
  const minY = Math.max(0, y0 | 0);
  const maxX = Math.min(w, (x0 + rw) | 0);
  const maxY = Math.min(h, (y0 + rh) | 0);
  for (let y = minY; y < maxY; y++) {
    px32.fill(col32, y * w + minX, y * w + maxX);
  }
}

function fillDiscPx(
  px32: Uint32Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  col32: number
): void {
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(w - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(h - 1, Math.ceil(cy + radius));
  for (let y = minY; y <= maxY; y++) {
    const dy = y + 0.5 - cy;
    const dySq = dy * dy;
    const row = y * w;
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dySq <= rSq) {
        px32[row + x] = col32;
      }
    }
  }
}

/**
 * Pure off-DOM 1px/tile RGBA rasterizer for all 3 planes (`1024x1024x4` per plane).
 * Produces crisp terrain underlays/overlays, tile-edge walls/doors/hedges/archways,
 * leafy tree rosettes, wheat, mining rocks, stairs, banks, altars, and the Wilderness ditch.
 */
export function bakeMinimapPlanesRgba(
  map: WorldMapData
): [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray] {
  const size = map.size || WORLD_SIZE;
  const ulLut = buildAbgrTable(UNDERLAY_COLORS as Record<number, string>, '#4D7A32');
  const ovLut = buildAbgrTable(OVERLAY_COLORS as Record<number, string>, '#787670');
  const oceanAbgr = hexToAbgr32(OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3');
  const voidAbgr = hexToAbgr32('#000000');

  // Pre-compute wall & object ABGR colors once
  const colDoor = hexToAbgr32('#FF2424');
  const colHedge = hexToAbgr32('#2A5E1E');
  const colStile = hexToAbgr32('#B0844A');
  const colFence = hexToAbgr32('#C4A876');
  const colLowStone = hexToAbgr32('#B6B2A8');
  const colArchway = hexToAbgr32('#D8D2C6');
  const colSandstone = hexToAbgr32('#F0DFB8');
  const colGothic = hexToAbgr32('#A4A2AC');
  const colWallDefault = hexToAbgr32('#F0ECE4');

  const colStairsBorder = hexToAbgr32('#FF2828');
  const colStairsCenter = hexToAbgr32('#FFE040');
  const colTreeOutline = hexToAbgr32('#142B0C');
  const colTreeDead = hexToAbgr32('#5E5346');
  const colTreeSnow = hexToAbgr32('#D8E6F0');
  const colTreePalm = hexToAbgr32('#4CA632');
  const colTreeNormal = hexToAbgr32('#2E6E1E');
  const colTreeCrown = hexToAbgr32('#5BB43A');
  const colWheat = hexToAbgr32('#D9B63E');
  const colRock = hexToAbgr32('#524F4A');
  const colGold = hexToAbgr32('#FFD030');
  const colWhite = hexToAbgr32('#FFFFFF');
  const colDitch = hexToAbgr32('#E82020');

  const planesOut: Uint8ClampedArray[] = [];
  const planesPx32: Uint32Array[] = [];

  for (let p = 0; p < PLANES; p++) {
    const rgba = new Uint8ClampedArray(size * size * 4);
    const px32 = new Uint32Array(rgba.buffer);
    px32.fill(p === 0 ? oceanAbgr : voidAbgr);

    const planeOffset = getTileIndex(p, 0, 0);
    for (let z = 0; z < size; z++) {
      const rowBase = planeOffset + z * size;
      const dstRow = z * size;
      for (let x = 0; x < size; x++) {
        const idx = rowBase + x;
        const ov = map.overlays[idx] as TileOverlayId;
        const ul = map.underlays[idx] as TileUnderlayId;
        if (p > 0 && ov === TileOverlay.NONE && map.buildingIds[idx] === 0) {
          continue;
        }
        px32[dstRow + x] = ov !== TileOverlay.NONE ? ovLut[ov] : ulLut[ul];
      }
    }

    planesOut.push(rgba);
    planesPx32.push(px32);
  }

  // Single-pass walls across all 3 planes
  for (let i = 0; i < map.walls.length; i++) {
    const wall = map.walls[i];
    const px32 = planesPx32[wall.plane];
    if (!px32) continue;
    const kind = String(wall.kind);
    const isDoor =
      kind === 'door_wood' ||
      kind === 'gate_wood' ||
      kind === 'gate_iron' ||
      kind === 'toll_gate' ||
      kind === 'portcullis';
    const col32 = isDoor
      ? colDoor
      : kind === 'wall_hedge'
        ? colHedge
        : kind === 'stile'
          ? colStile
          : kind === 'wall_fence'
            ? colFence
            : kind === 'wall_low_stone'
              ? colLowStone
              : kind === 'wall_archway'
                ? colArchway
                : kind === 'wall_sandstone'
                  ? colSandstone
                  : kind === 'wall_gothic'
                    ? colGothic
                    : colWallDefault;
    fillPixel(px32, size, size, wall.x, wall.z, col32);
  }

  // Single-pass objects across all 3 planes
  for (let i = 0; i < map.objects.length; i++) {
    const obj = map.objects[i];
    const px32 = planesPx32[obj.plane];
    if (!px32) continue;
    const cat = String(obj.category);
    const x = obj.x;
    const z = obj.z;

    if (cat === 'stairs' || cat === 'ladder' || cat === 'trapdoor') {
      fillRectPx(px32, size, size, x - 1, z - 1, 3, 3, colStairsBorder);
      fillPixel(px32, size, size, x, z, colStairsCenter);
    } else if (cat === 'tree') {
      const mod = (obj.modelId || '').toLowerCase();
      const cx = x + obj.width * 0.5;
      const cz = z + obj.depth * 0.5;
      const r = Math.max(1.1, Math.min(2.1, obj.width * 0.6));
      fillDiscPx(px32, size, size, cx, cz, r + 0.5, colTreeOutline);
      const isDead = mod.includes('dead');
      const isSnow = mod.includes('snow');
      const fillCol = isDead
        ? colTreeDead
        : isSnow
          ? colTreeSnow
          : mod.includes('palm') || mod.includes('banana')
            ? colTreePalm
            : colTreeNormal;
      fillDiscPx(px32, size, size, cx, cz, r, fillCol);
      if (!isDead && !isSnow) {
        fillPixel(px32, size, size, Math.round(cx - 0.5), Math.round(cz - 0.5), colTreeCrown);
      }
    } else if (cat === 'wheat') {
      fillPixel(px32, size, size, x, z, colWheat);
    } else if (cat === 'rock') {
      fillPixel(px32, size, size, x, z, colRock);
    } else if (cat === 'bank_booth' || cat === 'bank_chest' || cat === 'ge_booth' || cat === 'barrows_chest') {
      fillPixel(px32, size, size, x, z, colGold);
    } else if (cat === 'altar' || cat === 'godsword_altar') {
      fillPixel(px32, size, size, x, z, colWhite);
    } else if (cat === 'wilderness_ditch') {
      fillRectPx(px32, size, size, x, z, Math.max(1, obj.width), 1, colDitch);
    }
  }

  return [planesOut[0], planesOut[1], planesOut[2]];
}

/**
 * Reconstructs the live WorldMapData (rebuilding O(1) wallsById & objectsById Maps in <1ms)
 * from the zero-copy transferred worker payload.
 */
export function hydrateWorldMapTransfer(payload: WorldMapTransferPayload): WorldMapData {
  const wallsById = new Map<number, WallEdgeDef>();
  for (let i = 0; i < payload.walls.length; i++) {
    const w = payload.walls[i];
    wallsById.set(w.id, w);
  }
  const objectsById = new Map<number, WorldObjectDef>();
  for (let i = 0; i < payload.objects.length; i++) {
    const o = payload.objects[i];
    objectsById.set(o.id, o);
  }
  return {
    ...payload,
    wallsById,
    objectsById,
  };
}

// Worker runtime entrypoint (guarded so browser main-thread & Bun/Node imports never attach worker handlers)
const isDedicatedWorker =
  typeof self !== 'undefined' &&
  typeof document === 'undefined' &&
  typeof (globalThis as { process?: unknown }).process === 'undefined' &&
  typeof postMessage === 'function';

if (isDedicatedWorker) {
  self.onmessage = () => {
    try {
      const t0 = performance.now();
      const map = buildWorldMap();
      const t1 = performance.now();
      const minimapRgba = bakeMinimapPlanesRgba(map);
      const t2 = performance.now();

      const transferPayload: WorldMapTransferPayload = {
        size: map.size,
        planes: map.planes,
        heights: map.heights,
        waterHeights: map.waterHeights,
        underlays: map.underlays,
        overlays: map.overlays,
        overlayShapes: map.overlayShapes,
        overlayRotations: map.overlayRotations,
        buildingIds: map.buildingIds,
        bridgeTiles: map.bridgeTiles,
        collision: map.collision,
        buildings: map.buildings,
        bridges: map.bridges,
        walls: map.walls,
        objects: map.objects,
        transitions: map.transitions,
        groundSpawns: map.groundSpawns,
        undergroundRects: map.undergroundRects,
        regionLabels: map.regionLabels,
      };

      const transferables: Transferable[] = [
        transferPayload.heights.buffer,
        transferPayload.waterHeights.buffer,
        transferPayload.underlays.buffer,
        transferPayload.overlays.buffer,
        transferPayload.overlayShapes.buffer,
        transferPayload.overlayRotations.buffer,
        transferPayload.buildingIds.buffer,
        transferPayload.bridgeTiles.buffer,
        transferPayload.collision.buffer,
        minimapRgba[0].buffer,
        minimapRgba[1].buffer,
        minimapRgba[2].buffer,
      ];

      const response: WorldMapWorkerResponse = {
        ok: true,
        map: transferPayload,
        minimapRgba,
        buildMs: Math.round(t1 - t0),
        bakeMs: Math.round(t2 - t1),
      };
      (self as unknown as { postMessage(msg: unknown, transfer: Transferable[]): void }).postMessage(
        response,
        transferables
      );
    } catch (err) {
      const errMsg: WorldMapWorkerError = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      (self as unknown as { postMessage(msg: unknown): void }).postMessage(errMsg);
    }
  };
}
