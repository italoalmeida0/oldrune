// Procedural HDOS (2008-2010 RS HD) PBR Texture Suite for PixiJS 3D (@pixi/3d)
// Synthesizes all 21 crisp tileable 256x256 PBR texture sets once at boot (< 75ms, zero network assets):
// - sRGB BaseColor CanvasSource (autoGenerateMipmaps: true, repeat, anisotropy 4)
// - True Tangent-Space Normal Map (Sobel gradient from heightfield, rgba8unorm, green-up glTF)
// - Packed glTF MetallicRoughness Map (G = roughness, B = metallic, rgba8unorm)
// - Emissive Molten Magma Lava Map w/ zero-alloc Matrix UV scrolling!

import { BufferImageSource, CanvasSource, Matrix, Texture } from 'pixi.js';
import { Material3D } from '@pixi/3d';

export type HdosTextureId =
  | 'stone_castle'
  | 'stone_white_falador'
  | 'stone_cottage'
  | 'stone_gothic'
  | 'wall_black_knight'
  | 'stucco_desert'
  | 'tudor_plaster'
  | 'timber_palisade'
  | 'wall_log_horizontal'
  | 'hedge_boxwood'
  | 'cavern_rock'
  | 'roof_clay_tile'
  | 'roof_slate'
  | 'roof_thatch'
  | 'road_cobble'
  | 'road_gravel_dirt'
  | 'floor_plank'
  | 'floor_flagstone'
  | 'floor_checker'
  | 'carpet_red'
  | 'carpet_blue'
  | 'terrain_turf_detail'
  | 'swamp_moss'
  | 'snow_frost'
  | 'lava_magma';

export interface HdosPbrTextureSet {
  id: HdosTextureId;
  baseColorTexture: Texture;
  normalTexture: Texture;
  metallicRoughnessTexture: Texture;
  emissiveTexture?: Texture;
  normalScale: number;
  roughness: number;
  metallic: number;
}

const TEX_SIZE = 256;

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function tileFbm(u: number, v: number, baseFreq: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = baseFreq;
  for (let o = 0; o < 3; o++) {
    sum += tileNoise(u * freq, v * freq, freq, seed + o * 97) * amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / 0.9625;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = TEX_SIZE;
  c.height = TEX_SIZE;
  return [c, c.getContext('2d')];
}

function canvasToTileTexture(canvas: HTMLCanvasElement, anisotropy = 8): Texture {
  return new Texture({
    source: new CanvasSource({
      resource: canvas,
      autoGenerateMipmaps: true,
      addressMode: 'repeat',
      maxAnisotropy: anisotropy,
    }),
  });
}

/**
 * Convert a 256x256 tileable heightfield buffer (R channel = height) into a crisp
 * glTF green-up tangent-space normal map (`format: 'rgba8unorm'`, mipmapped + repeat).
 */
function heightToNormalTexture(bumpRgba: Uint8ClampedArray, size = TEX_SIZE, strength = 2.2, anisotropy = 8): Texture {
  const out = new Uint8Array(size * size * 4);
  const mask = size - 1;
  const hAt = (x: number, y: number) => bumpRgba[((y & mask) * size + (x & mask)) << 2] / 255;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = hAt(x - 1, y);
      const hR = hAt(x + 1, y);
      const hU = hAt(x, y - 1);
      const hD = hAt(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength; // glTF green-up convention
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * size + x) * 4;
      out[o] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }

  return new Texture({
    source: new BufferImageSource({
      resource: out,
      width: size,
      height: size,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      addressMode: 'repeat',
      maxAnisotropy: anisotropy,
    }),
  });
}

/**
 * Pack glTF MetallicRoughness texture (G = roughness, B = metallic, `format: 'rgba8unorm'`).
 */
function packMetallicRoughnessTexture(
  roughRgba: Uint8ClampedArray,
  metalByte: number,
  size = TEX_SIZE,
  anisotropy = 8
): Texture {
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const o = i << 2;
    out[o] = 255;
    out[o + 1] = roughRgba[o];
    out[o + 2] = metalByte;
    out[o + 3] = 255;
  }
  return new Texture({
    source: new BufferImageSource({
      resource: out,
      width: size,
      height: size,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      addressMode: 'repeat',
      maxAnisotropy: anisotropy,
    }),
  });
}

interface PixelWriteContext {
  diff: Uint8ClampedArray;
  bump: Uint8ClampedArray;
  rough: Uint8ClampedArray;
  emissive?: Uint8ClampedArray;
}

function setGray(arr: Uint8ClampedArray, idx: number, val: number): void {
  const b = clampByte(val);
  arr[idx] = b;
  arr[idx + 1] = b;
  arr[idx + 2] = b;
}

function buildPixelTexture(
  id: HdosTextureId,
  opts: { bumpScale: number; roughness: number; metalness?: number; emissive?: boolean },
  painter: (u: number, v: number, px: number, py: number, out: PixelWriteContext, idx: number) => void
): HdosPbrTextureSet {
  const [diffCanvas, diffCtx] = makeCanvas();
  const diffImg = diffCtx ? diffCtx.createImageData(TEX_SIZE, TEX_SIZE) : null;
  const bumpBuf = new Uint8ClampedArray(TEX_SIZE * TEX_SIZE * 4);
  const roughBuf = new Uint8ClampedArray(TEX_SIZE * TEX_SIZE * 4);

  let emissiveCanvas: HTMLCanvasElement | undefined;
  let emissiveCtx: CanvasRenderingContext2D | null = null;
  let emissiveImg: ImageData | null = null;
  if (opts.emissive) {
    const [ec, ectx] = makeCanvas();
    emissiveCanvas = ec;
    emissiveCtx = ectx;
    emissiveImg = ectx ? ectx.createImageData(TEX_SIZE, TEX_SIZE) : null;
  }

  if (diffImg) {
    const out: PixelWriteContext = {
      diff: diffImg.data,
      bump: bumpBuf,
      rough: roughBuf,
      emissive: emissiveImg?.data,
    };
    for (let y = 0; y < TEX_SIZE; y++) {
      const v = y / TEX_SIZE;
      for (let x = 0; x < TEX_SIZE; x++) {
        const u = x / TEX_SIZE;
        const idx = (y * TEX_SIZE + x) * 4;
        painter(u, v, x, y, out, idx);
        out.diff[idx + 3] = 255;
        bumpBuf[idx + 3] = 255;
        roughBuf[idx + 3] = 255;
        if (out.emissive) out.emissive[idx + 3] = 255;
      }
    }
    diffCtx?.putImageData(diffImg, 0, 0);
    if (emissiveCtx && emissiveImg) {
      emissiveCtx.putImageData(emissiveImg, 0, 0);
    }
  }

  const normalStrength = Math.max(0.8, Math.min(3.5, opts.bumpScale * 24));
  const metallic = opts.metalness ?? 0.0;
  const metalByte = clampByte(metallic * 255);

  return {
    id,
    baseColorTexture: canvasToTileTexture(diffCanvas),
    normalTexture: heightToNormalTexture(bumpBuf, TEX_SIZE, normalStrength),
    metallicRoughnessTexture: packMetallicRoughnessTexture(roughBuf, metalByte, TEX_SIZE),
    emissiveTexture: emissiveCanvas ? canvasToTileTexture(emissiveCanvas) : undefined,
    normalScale: Math.max(0.35, Math.min(1.15, opts.bumpScale * 10)),
    roughness: opts.roughness,
    metallic,
  };
}

function makeStoneMasonry(
  id: HdosTextureId,
  cfg: {
    rows: number;
    cols: number;
    baseRGB: [number, number, number];
    mortarRGB: [number, number, number];
    mossRGB?: [number, number, number];
    mortarW: number;
    colorVar: number;
    bumpScale: number;
    roughness: number;
    seed: number;
  }
): HdosPbrTextureSet {
  return buildPixelTexture(
    id,
    { bumpScale: cfg.bumpScale, roughness: cfg.roughness },
    (u, v, _px, _py, out, idx) => {
      const rowF = v * cfg.rows;
      const row = Math.floor(rowF);
      const rowFrac = rowF - row;
      const stagger = (row & 1) * 0.5;
      const colF = u * cfg.cols + stagger;
      const col = Math.floor(colF);
      const colFrac = colF - col;

      const wrapCol = ((col % cfg.cols) + cfg.cols) % cfg.cols;
      const wrapRow = ((row % cfg.rows) + cfg.rows) % cfg.rows;
      const blockRand = hash2(wrapCol, wrapRow, cfg.seed);
      const grain = tileFbm(u, v, 12, cfg.seed + 11) - 0.5;
      const micro = tileNoise(u * 48, v * 48, 48, cfg.seed + 37) - 0.5;

      const edgeW = cfg.mortarW + grain * 0.015;
      const dx = Math.min(colFrac, 1 - colFrac);
      const dy = Math.min(rowFrac, 1 - rowFrac);
      const distToEdge = Math.min(dx * (cfg.rows / cfg.cols), dy);

      const isMortar = distToEdge < edgeW;
      const bevel = Math.max(0, Math.min(1, (distToEdge - edgeW) / 0.09));
      const bevelShade = 0.84 + 0.18 * bevel;

      let r: number;
      let g: number;
      let b: number;
      let hVal: number;
      let rVal: number;

      if (isMortar) {
        const mVar = 0.88 + grain * 0.25;
        r = cfg.mortarRGB[0] * mVar;
        g = cfg.mortarRGB[1] * mVar;
        b = cfg.mortarRGB[2] * mVar;
        hVal = 40 + micro * 35;
        rVal = 242;
      } else {
        const shade = (1 + (blockRand - 0.5) * cfg.colorVar + grain * 0.14 + micro * 0.05) * bevelShade;
        const topLift = 1.05 - rowFrac * 0.09;
        r = cfg.baseRGB[0] * shade * topLift;
        g = cfg.baseRGB[1] * shade * topLift;
        b = cfg.baseRGB[2] * shade * topLift;
        hVal = 135 + bevel * 85 + grain * 36 + micro * 16;
        rVal = 195 + (1 - bevel) * 40 + grain * 25;

        if (cfg.mossRGB) {
          const mossNoise = tileFbm(u, v, 6, cfg.seed + 211);
          const mossFactor = Math.max(0, (mossNoise - 0.62) * 2.4) * (1.15 - bevel * 0.6);
          if (mossFactor > 0) {
            const mf = Math.min(0.55, mossFactor);
            r = r * (1 - mf) + cfg.mossRGB[0] * mf;
            g = g * (1 - mf) + cfg.mossRGB[1] * mf;
            b = b * (1 - mf) + cfg.mossRGB[2] * mf;
          }
        }
      }

      out.diff[idx] = clampByte(r);
      out.diff[idx + 1] = clampByte(g);
      out.diff[idx + 2] = clampByte(b);
      setGray(out.bump, idx, hVal);
      setGray(out.rough, idx, rVal);
    }
  );
}

function makeScallopedRoof(
  id: HdosTextureId,
  baseRGB: [number, number, number],
  shadowRGB: [number, number, number],
  roughness: number,
  seed: number
): HdosPbrTextureSet {
  const rows = 8;
  const cols = 8;
  return buildPixelTexture(
    id,
    { bumpScale: 0.12, roughness },
    (u, v, _px, _py, out, idx) => {
      const rf = v * rows;
      const row = Math.floor(rf);
      const fy = rf - row;
      const cf = u * cols + (row & 1) * 0.5;
      const col = Math.floor(cf);
      const fx = cf - col;

      const wrapCol = ((col % cols) + cols) % cols;
      const wrapRow = ((row % rows) + rows) % rows;
      const tileRand = hash2(wrapCol, wrapRow, seed);
      const grain = tileFbm(u, v, 14, seed + 17) - 0.5;

      const dxCenter = (fx - 0.5) * 2;
      const scallopBottom = 0.86 + Math.sqrt(Math.max(0, 1 - dxCenter * dxCenter * 0.85)) * 0.14;
      const distBottom = scallopBottom - fy;
      const sideGap = Math.min(fx, 1 - fx);

      const isSeam = distBottom < 0.08 || sideGap < 0.045;
      const upperShadow = fy < 0.16 ? 0.65 + (fy / 0.16) * 0.35 : 1.0;

      if (isSeam) {
        out.diff[idx] = clampByte(shadowRGB[0]);
        out.diff[idx + 1] = clampByte(shadowRGB[1]);
        out.diff[idx + 2] = clampByte(shadowRGB[2]);
        setGray(out.bump, idx, 35);
        setGray(out.rough, idx, 235);
      } else {
        const crown = 0.92 + (1 - Math.abs(dxCenter)) * 0.14;
        const slope = 0.86 + fy * 0.22;
        const shade = (1 + (tileRand - 0.5) * 0.22 + grain * 0.1) * upperShadow * crown * slope;
        out.diff[idx] = clampByte(baseRGB[0] * shade);
        out.diff[idx + 1] = clampByte(baseRGB[1] * shade);
        out.diff[idx + 2] = clampByte(baseRGB[2] * shade);
        setGray(out.bump, idx, 105 + fy * 115 + (1 - Math.abs(dxCenter)) * 28);
        setGray(out.rough, idx, 165 + grain * 35);
      }
    }
  );
}

function makeCobbleRoad(): HdosPbrTextureSet {
  const cells = 7;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);
  const stoneTone = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const k = cy * cells + cx;
      ptsX[k] = cx + 0.18 + hash2(cx, cy, 301) * 0.64;
      ptsY[k] = cy + 0.18 + hash2(cx, cy, 409) * 0.64;
      stoneTone[k] = 0.78 + hash2(cx, cy, 521) * 0.36;
    }
  }

  return buildPixelTexture(
    'road_cobble',
    { bumpScale: 0.11, roughness: 0.82 },
    (u, v, _px, _py, out, idx) => {
      const gx = u * cells;
      const gy = v * cells;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);

      let d1 = 99;
      let d2 = 99;
      let bestK = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = (((ix + ox) % cells) + cells) % cells;
          const cy = (((iy + oy) % cells) + cells) % cells;
          const k = cy * cells + cx;
          const px = ptsX[k] + Math.floor((ix + ox) / cells) * cells;
          const py = ptsY[k] + Math.floor((iy + oy) / cells) * cells;
          const dist = Math.hypot(gx - px, gy - py);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestK = k;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const borderDist = d2 - d1;
      const grain = tileFbm(u, v, 16, 613) - 0.5;

      if (borderDist < 0.095) {
        const m = 0.85 + grain * 0.3;
        out.diff[idx] = clampByte(72 * m);
        out.diff[idx + 1] = clampByte(70 * m);
        out.diff[idx + 2] = clampByte(64 * m);
        setGray(out.bump, idx, 32);
        setGray(out.rough, idx, 245);
      } else {
        const dome = Math.min(1, (borderDist - 0.095) / 0.22);
        const shade = stoneTone[bestK] * (0.78 + dome * 0.28 + grain * 0.16);
        const tintWarm = bestK % 3 === 0 ? 1.04 : bestK % 3 === 1 ? 0.97 : 1.0;
        out.diff[idx] = clampByte(142 * shade * tintWarm);
        out.diff[idx + 1] = clampByte(140 * shade);
        out.diff[idx + 2] = clampByte((134 * shade) / tintWarm);
        setGray(out.bump, idx, 95 + dome * 145 + grain * 22);
        setGray(out.rough, idx, 185 + (1 - dome) * 45);
      }
    }
  );
}

function makeLavaMagma(): HdosPbrTextureSet {
  const cells = 5;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const k = cy * cells + cx;
      ptsX[k] = cx + 0.15 + hash2(cx, cy, 907) * 0.7;
      ptsY[k] = cy + 0.15 + hash2(cx, cy, 941) * 0.7;
    }
  }

  return buildPixelTexture(
    'lava_magma',
    { bumpScale: 0.07, roughness: 0.45, emissive: true },
    (u, v, _px, _py, out, idx) => {
      const warpX = (tileFbm(u, v, 4, 977) - 0.5) * 0.35;
      const warpY = (tileFbm(u + 0.3, v + 0.7, 4, 991) - 0.5) * 0.35;
      const gx = ((((u + warpX) % 1) + 1) % 1) * cells;
      const gy = ((((v + warpY) % 1) + 1) % 1) * cells;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);

      let d1 = 99;
      let d2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = (((ix + ox) % cells) + cells) % cells;
          const cy = (((iy + oy) % cells) + cells) % cells;
          const k = cy * cells + cx;
          const px = ptsX[k] + Math.floor((ix + ox) / cells) * cells;
          const py = ptsY[k] + Math.floor((iy + oy) / cells) * cells;
          const dist = Math.hypot(gx - px, gy - py);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const crack = Math.max(0, 1 - (d2 - d1) / 0.26);
      const glow = Math.pow(crack, 1.35);
      const r = 48 + glow * 207;
      const g = 24 + Math.pow(glow, 1.4) * 205;
      const b = 18 + Math.pow(glow, 3.0) * 110;

      out.diff[idx] = clampByte(r);
      out.diff[idx + 1] = clampByte(g);
      out.diff[idx + 2] = clampByte(b);
      setGray(out.bump, idx, 220 - glow * 165);
      setGray(out.rough, idx, 225 - glow * 160);
      if (out.emissive) {
        out.emissive[idx] = clampByte(glow * 255);
        out.emissive[idx + 1] = clampByte(Math.pow(glow, 1.5) * 215);
        out.emissive[idx + 2] = clampByte(Math.pow(glow, 3.2) * 95);
      }
    }
  );
}

export class HdosTextureLibrary {
  private readonly sets = new Map<HdosTextureId, HdosPbrTextureSet>();
  private readonly materials = new Map<string, Material3D>();
  private readonly classicMaterials = new Map<string, Material3D>();
  private readonly lavaMaterials: Material3D[] = [];
  private readonly lavaUvMatrix = new Matrix();

  constructor() {
    this.generateAll();
  }

  private generateAll(): void {
    // 1. Stone Masonry Variants
    this.sets.set(
      'stone_castle',
      makeStoneMasonry('stone_castle', {
        rows: 8,
        cols: 4,
        baseRGB: [148, 152, 156],
        mortarRGB: [64, 68, 72],
        mossRGB: [88, 114, 54],
        mortarW: 0.048,
        colorVar: 0.22,
        bumpScale: 0.09,
        roughness: 0.86,
        seed: 101,
      })
    );

    this.sets.set(
      'stone_white_falador',
      makeStoneMasonry('stone_white_falador', {
        rows: 8,
        cols: 4,
        // Authentic warm ivory Falador limestone blocks (not cold gray!)
        baseRGB: [236, 230, 214],
        mortarRGB: [158, 150, 134],
        mortarW: 0.04,
        colorVar: 0.12,
        bumpScale: 0.07,
        roughness: 0.78,
        seed: 103,
      })
    );

    this.sets.set(
      'stone_cottage',
      makeStoneMasonry('stone_cottage', {
        rows: 7,
        cols: 4,
        baseRGB: [142, 132, 116],
        mortarRGB: [68, 63, 56],
        mossRGB: [86, 106, 52],
        mortarW: 0.055,
        colorVar: 0.26,
        bumpScale: 0.1,
        roughness: 0.9,
        seed: 107,
      })
    );

    this.sets.set(
      'stone_gothic',
      makeStoneMasonry('stone_gothic', {
        rows: 8,
        cols: 4,
        baseRGB: [90, 96, 108],
        mortarRGB: [40, 44, 52],
        mossRGB: [62, 82, 54],
        mortarW: 0.05,
        colorVar: 0.2,
        bumpScale: 0.09,
        roughness: 0.84,
        seed: 109,
      })
    );

    // 1b. Black Knights' Fortress & Dark Wizards' Tower Charcoal Ashlar Stone
    this.sets.set(
      'wall_black_knight',
      makeStoneMasonry('wall_black_knight', {
        rows: 8,
        cols: 4,
        baseRGB: [56, 58, 64],
        mortarRGB: [24, 25, 30],
        mossRGB: [42, 48, 44],
        mortarW: 0.052,
        colorVar: 0.18,
        bumpScale: 0.11,
        roughness: 0.86,
        seed: 113,
      })
    );

    // 2. Pure Whitewashed Desert Stucco (Al Kharid)
    this.sets.set(
      'stucco_desert',
      buildPixelTexture('stucco_desert', { bumpScale: 0.042, roughness: 0.88 }, (u, v, _px, _py, out, idx) => {
        const fbm = tileFbm(u, v, 8, 211);
        const band = Math.sin(v * Math.PI * 8) * 0.025;
        const micro = (tileNoise(u * 32, v * 32, 32, 223) - 0.5) * 0.045;
        const s = 0.96 + (fbm - 0.5) * 0.10 + band + micro;
        out.diff[idx] = clampByte(246 * s);
        out.diff[idx + 1] = clampByte(240 * s);
        out.diff[idx + 2] = clampByte(226 * s);
        setGray(out.bump, idx, 128 + (fbm - 0.5) * 85 + micro * 150);
        setGray(out.rough, idx, 222 + (fbm - 0.5) * 28);
      })
    );

    // 3. Tudor Plaster + Diagonal X-Braced Oak Timber Framing
    this.sets.set(
      'tudor_plaster',
      buildPixelTexture('tudor_plaster', { bumpScale: 0.08, roughness: 0.84 }, (u, v, _px, _py, out, idx) => {
        const fbm = tileFbm(u, v, 10, 233);
        const woodGrain = tileFbm(u * 2, v * 8, 8, 241) - 0.5;
        const isTopBottomBeam = v < 0.08 || v > 0.92 || Math.abs(v - 0.48) < 0.045;
        const isSidePost = u < 0.07 || u > 0.93 || Math.abs(u - 0.5) < 0.038;
        const diag1 = v > 0.5 && Math.abs(((u * 2) % 1) - (v - 0.5) * 2) < 0.085;
        const diag2 = v > 0.5 && Math.abs(1 - ((u * 2) % 1) - (v - 0.5) * 2) < 0.085;
        const isBeam = isTopBottomBeam || isSidePost || diag1 || diag2;

        if (isBeam) {
          const s = 0.92 + woodGrain * 0.25;
          out.diff[idx] = clampByte(96 * s);
          out.diff[idx + 1] = clampByte(66 * s);
          out.diff[idx + 2] = clampByte(38 * s);
          setGray(out.bump, idx, 208 + woodGrain * 45);
          setGray(out.rough, idx, 195 + woodGrain * 30);
        } else {
          const s = 0.95 + (fbm - 0.5) * 0.14;
          out.diff[idx] = clampByte(236 * s);
          out.diff[idx + 1] = clampByte(228 * s);
          out.diff[idx + 2] = clampByte(210 * s);
          setGray(out.bump, idx, 105 + (fbm - 0.5) * 65);
          setGray(out.rough, idx, 224);
        }
      })
    );

    // 4. Vertical Timber Palisade Logs
    this.sets.set(
      'timber_palisade',
      buildPixelTexture('timber_palisade', { bumpScale: 0.11, roughness: 0.88 }, (u, v, _px, _py, out, idx) => {
        const logs = 6;
        const lf = u * logs;
        const li = Math.floor(lf);
        const fx = lf - li;
        const rand = hash2(li % logs, 0, 263);
        const bark = tileFbm(u * 2, v, 10, 271) - 0.5;
        const cyl = Math.sin(fx * Math.PI);
        const isGap = fx < 0.06 || fx > 0.94;
        if (isGap) {
          out.diff[idx] = 44;
          out.diff[idx + 1] = 32;
          out.diff[idx + 2] = 20;
          setGray(out.bump, idx, 25);
          setGray(out.rough, idx, 245);
        } else {
          const s = 0.72 + cyl * 0.36 + (rand - 0.5) * 0.2 + bark * 0.18;
          out.diff[idx] = clampByte(132 * s);
          out.diff[idx + 1] = clampByte(100 * s);
          out.diff[idx + 2] = clampByte(66 * s);
          setGray(out.bump, idx, 65 + cyl * 165 + bark * 35);
          setGray(out.rough, idx, 215 + bark * 25);
        }
      })
    );

    // 4b. Horizontal-Log Wooden Cabins (Rimmington & Woodland Cottages)
    this.sets.set(
      'wall_log_horizontal',
      buildPixelTexture('wall_log_horizontal', { bumpScale: 0.11, roughness: 0.87 }, (u, v, _px, _py, out, idx) => {
        const logs = 7;
        const lf = v * logs;
        const li = Math.floor(lf);
        const fy = lf - li;
        const rand = hash2(0, li % logs, 277);
        const bark = tileFbm(u, v * 2, 10, 283) - 0.5;
        const cyl = Math.sin(fy * Math.PI);
        const isChink = fy < 0.07 || fy > 0.93;
        if (isChink) {
          out.diff[idx] = 52;
          out.diff[idx + 1] = 39;
          out.diff[idx + 2] = 27;
          setGray(out.bump, idx, 24);
          setGray(out.rough, idx, 244);
        } else {
          const s = 0.72 + cyl * 0.36 + (rand - 0.5) * 0.18 + bark * 0.18;
          out.diff[idx] = clampByte(138 * s);
          out.diff[idx + 1] = clampByte(98 * s);
          out.diff[idx + 2] = clampByte(62 * s);
          setGray(out.bump, idx, 65 + cyl * 165 + bark * 35);
          setGray(out.rough, idx, 214 + bark * 24);
        }
      })
    );

    // 4c. Clipped Boxwood Garden Hedge (Falador Park, Varrock Palace, Lumbridge)
    this.sets.set(
      'hedge_boxwood',
      buildPixelTexture('hedge_boxwood', { bumpScale: 0.13, roughness: 0.92 }, (u, v, _px, _py, out, idx) => {
        const leaf1 = tileNoise(u * 36, v * 36, 36, 307);
        const leaf2 = tileNoise(u * 18, v * 18, 18, 313);
        const broad = tileFbm(u, v, 6, 319);
        const m = 0.62 + leaf1 * 0.34 + leaf2 * 0.22 + (broad - 0.5) * 0.16;
        out.diff[idx] = clampByte(58 * m);
        out.diff[idx + 1] = clampByte(116 * m);
        out.diff[idx + 2] = clampByte(44 * m);
        setGray(out.bump, idx, 55 + leaf1 * 135 + leaf2 * 60);
        setGray(out.rough, idx, 224 + (1 - leaf1) * 26);
      })
    );

    // 5. Chiseled Limestone & Slate Cavern Stone (readable HDOS dungeon masonry contrast, NEVER black sludge!)
    this.sets.set(
      'cavern_rock',
      buildPixelTexture('cavern_rock', { bumpScale: 0.14, roughness: 0.9 }, (u, v, _px, _py, out, idx) => {
        const f1 = tileFbm(u, v, 6, 281);
        const f2 = tileFbm(u + 0.4, v + 0.2, 16, 293);
        const ridge = Math.abs(f1 - 0.5) * 2;
        const seamU = Math.abs(((u * 4 + f1 * 0.14) % 1) - 0.5);
        const seamV = Math.abs(((v * 4 + f2 * 0.12) % 1) - 0.5);
        const crack = seamU > 0.465 || seamV > 0.465 ? 0.72 : 1.0;
        const s = (0.76 + ridge * 0.42 + (f2 - 0.5) * 0.24) * crack;
        out.diff[idx] = clampByte(118 * s);
        out.diff[idx + 1] = clampByte(114 * s);
        out.diff[idx + 2] = clampByte(108 * s);
        setGray(out.bump, idx, (72 + ridge * 155 + (f2 - 0.5) * 45) * crack);
        setGray(out.rough, idx, 226);
      })
    );

    // 6. Roofs: Crisp Red-Terracotta Clay Shingles (Falador/Lumbridge Church), Slate, Golden Reed Thatch
    this.sets.set('roof_clay_tile', makeScallopedRoof('roof_clay_tile', [184, 76, 52], [82, 30, 22], 0.74, 311));
    this.sets.set('roof_slate', makeScallopedRoof('roof_slate', [124, 134, 146], [52, 58, 66], 0.66, 317));

    this.sets.set(
      'roof_thatch',
      buildPixelTexture('roof_thatch', { bumpScale: 0.13, roughness: 0.95 }, (u, v, _px, _py, out, idx) => {
        const reed = tileNoise(u * 64, v * 8, 64, 331);
        const bundle = tileFbm(u * 2, v, 8, 337);
        const tier = (v * 5) % 1;
        const tierShadow = tier < 0.12 ? 0.74 + (tier / 0.12) * 0.26 : 1.0;
        const s = (0.78 + reed * 0.34 + (bundle - 0.5) * 0.22) * tierShadow;
        out.diff[idx] = clampByte(192 * s);
        out.diff[idx + 1] = clampByte(170 * s);
        out.diff[idx + 2] = clampByte(104 * s);
        setGray(out.bump, idx, 55 + reed * 155 + tier * 40);
        setGray(out.rough, idx, 240);
      })
    );

    // 7. Roads & Floors
    this.sets.set('road_cobble', makeCobbleRoad());

    this.sets.set(
      'road_gravel_dirt',
      buildPixelTexture('road_gravel_dirt', { bumpScale: 0.085, roughness: 0.92 }, (u, v, _px, _py, out, idx) => {
        const fbm = tileFbm(u, v, 10, 419);
        const pebble = tileNoise(u * 40, v * 40, 40, 431);
        const speck = pebble > 0.78 ? 1.18 : pebble < 0.15 ? 0.82 : 1.0;
        const s = (0.86 + (fbm - 0.5) * 0.26) * speck;
        out.diff[idx] = clampByte(156 * s);
        out.diff[idx + 1] = clampByte(142 * s);
        out.diff[idx + 2] = clampByte(116 * s);
        setGray(out.bump, idx, 105 + (fbm - 0.5) * 75 + (pebble > 0.78 ? 75 : 0));
        setGray(out.rough, idx, 232);
      })
    );

    this.sets.set(
      'floor_plank',
      buildPixelTexture('floor_plank', { bumpScale: 0.07, roughness: 0.72 }, (u, v, _px, _py, out, idx) => {
        const planks = 6;
        const pf = v * planks;
        const pi = Math.floor(pf);
        const fy = pf - pi;
        const joint = (((u * 2 + (pi & 1) * 0.5) % 1) + 1) % 1;
        const plankRand = hash2(pi % planks, Math.floor(u * 2 + (pi & 1) * 0.5) & 3, 443);
        const grain = tileFbm(u, v * 4, 8, 449) - 0.5;
        const isSeam = fy < 0.055 || fy > 0.945 || joint < 0.018;
        const isNail =
          (Math.abs(joint - 0.05) < 0.014 || Math.abs(joint - 0.95) < 0.014) &&
          (Math.abs(fy - 0.25) < 0.07 || Math.abs(fy - 0.75) < 0.07);

        if (isSeam || isNail) {
          out.diff[idx] = 48;
          out.diff[idx + 1] = 32;
          out.diff[idx + 2] = 18;
          setGray(out.bump, idx, isNail ? 80 : 30);
          setGray(out.rough, idx, 235);
        } else {
          const s = 0.88 + (plankRand - 0.5) * 0.22 + grain * 0.18;
          out.diff[idx] = clampByte(140 * s);
          out.diff[idx + 1] = clampByte(98 * s);
          out.diff[idx + 2] = clampByte(58 * s);
          setGray(out.bump, idx, 155 + grain * 55);
          setGray(out.rough, idx, 172 + grain * 30);
        }
      })
    );

    this.sets.set(
      'floor_flagstone',
      makeStoneMasonry('floor_flagstone', {
        rows: 4,
        cols: 4,
        baseRGB: [170, 171, 166],
        mortarRGB: [78, 80, 84],
        mortarW: 0.04,
        colorVar: 0.18,
        bumpScale: 0.08,
        roughness: 0.76,
        seed: 461,
      })
    );

    this.sets.set(
      'floor_checker',
      buildPixelTexture('floor_checker', { bumpScale: 0.025, roughness: 0.34, metalness: 0.08 }, (u, v, _px, _py, out, idx) => {
        const tiles = 4;
        const tx = Math.floor(u * tiles);
        const ty = Math.floor(v * tiles);
        const fx = u * tiles - tx;
        const fy = v * tiles - ty;
        const vein = tileFbm(u, v, 8, 479) - 0.5;
        const isWhite = ((tx + ty) & 1) === 0;
        const isGrout = fx < 0.025 || fx > 0.975 || fy < 0.025 || fy > 0.975;
        if (isGrout) {
          out.diff[idx] = 112;
          out.diff[idx + 1] = 112;
          out.diff[idx + 2] = 112;
          setGray(out.bump, idx, 70);
          setGray(out.rough, idx, 210);
        } else if (isWhite) {
          const s = 0.96 + vein * 0.1;
          out.diff[idx] = clampByte(240 * s);
          out.diff[idx + 1] = clampByte(238 * s);
          out.diff[idx + 2] = clampByte(232 * s);
          setGray(out.bump, idx, 185);
          setGray(out.rough, idx, 88);
        } else {
          const s = 1 + vein * 0.25;
          out.diff[idx] = clampByte(34 * s);
          out.diff[idx + 1] = clampByte(38 * s);
          out.diff[idx + 2] = clampByte(44 * s);
          setGray(out.bump, idx, 185);
          setGray(out.rough, idx, 82);
        }
      })
    );

    const makeCarpet = (id: 'carpet_red' | 'carpet_blue', rgb: [number, number, number], seed: number) =>
      buildPixelTexture(id, { bumpScale: 0.038, roughness: 0.94 }, (u, v, _px, _py, out, idx) => {
        const warp = Math.sin(u * Math.PI * 128) * 0.035;
        const weft = Math.sin(v * Math.PI * 128) * 0.03;
        const weave = 1.0 + warp + weft;
        const fbm = tileFbm(u, v, 8, seed) - 0.5;

        const du = Math.abs(((u * 2) % 1) - 0.5);
        const dv = Math.abs(((v * 2) % 1) - 0.5);
        const diamond = Math.abs(du + dv - 0.44);
        const innerRing = Math.abs(Math.hypot(du, dv) - 0.16);
        const motif =
          (diamond < 0.032 ? 1.0 - diamond / 0.032 : 0) * 0.55 +
          (innerRing < 0.025 ? 1.0 - innerRing / 0.025 : 0) * 0.45;

        const baseMod = weave * (0.94 + fbm * 0.14);
        const goldBlend = motif * 0.24;
        const r = rgb[0] * baseMod * (1 - goldBlend) + 206 * goldBlend;
        const g = rgb[1] * baseMod * (1 - goldBlend) + 172 * goldBlend;
        const b = rgb[2] * baseMod * (1 - goldBlend) + 78 * goldBlend;
        out.diff[idx] = clampByte(r);
        out.diff[idx + 1] = clampByte(g);
        out.diff[idx + 2] = clampByte(b);
        setGray(out.bump, idx, 124 + (warp - weft) * 420 + motif * 28);
        setGray(out.rough, idx, 238 - motif * 28);
      });

    this.sets.set('carpet_red', makeCarpet('carpet_red', [148, 30, 34], 503));
    this.sets.set('carpet_blue', makeCarpet('carpet_blue', [34, 72, 148], 509));

    // 8. World-Space Turf / Soil / Sand Micro-Detail Texture
    this.sets.set(
      'terrain_turf_detail',
      buildPixelTexture('terrain_turf_detail', { bumpScale: 0.075, roughness: 0.92 }, (u, v, _px, _py, out, idx) => {
        const broad = tileFbm(u, v, 6, 541);
        const blade = tileNoise(u * 44, v * 44, 44, 547);
        const streak = tileNoise(u * 24, v * 64, 64, 557);
        const mod = 0.84 + broad * 0.18 + (blade - 0.5) * 0.14 + (streak - 0.5) * 0.08;
        const val = clampByte(242 * mod);
        out.diff[idx] = val;
        out.diff[idx + 1] = clampByte(val * 1.01);
        out.diff[idx + 2] = clampByte(val * 0.98);
        setGray(out.bump, idx, 90 + blade * 110 + streak * 55);
        setGray(out.rough, idx, 224 + (1 - blade) * 26);
      })
    );

    // 8a. Lumbridge Swamp Deep Emerald-Teal Mossy Turf (#29694D)
    this.sets.set(
      'swamp_moss',
      buildPixelTexture('swamp_moss', { bumpScale: 0.085, roughness: 0.9 }, (u, v, _px, _py, out, idx) => {
        const broad = tileFbm(u, v, 6, 563);
        const tuft = tileNoise(u * 40, v * 40, 40, 569);
        const slick = tileFbm(u * 2, v * 2, 10, 577);
        const mod = 0.8 + broad * 0.24 + (tuft - 0.5) * 0.16;
        out.diff[idx] = clampByte(192 * mod);
        out.diff[idx + 1] = clampByte(242 * mod);
        out.diff[idx + 2] = clampByte(226 * mod);
        setGray(out.bump, idx, 88 + tuft * 115 + (broad - 0.5) * 45);
        setGray(out.rough, idx, slick > 0.65 ? 168 : 226 + (1 - tuft) * 24);
      })
    );

    // 8b. Crisp Arctic Snowdrift & Frost Grain
    this.sets.set(
      'snow_frost',
      buildPixelTexture('snow_frost', { bumpScale: 0.045, roughness: 0.68, metalness: 0.04 }, (u, v, _px, _py, out, idx) => {
        const drift = tileFbm(u * 1.5, v * 0.8, 6, 613);
        const sparkle = tileNoise(u * 64, v * 64, 64, 617);
        const glint = sparkle > 0.94 ? 1.07 : 1.0;
        const mod = (0.91 + drift * 0.14) * glint;
        out.diff[idx] = clampByte(234 * mod);
        out.diff[idx + 1] = clampByte(242 * mod);
        out.diff[idx + 2] = clampByte(252 * mod);
        setGray(out.bump, idx, 108 + drift * 96 + (sparkle - 0.5) * 35);
        setGray(out.rough, idx, sparkle > 0.94 ? 72 : 178 + (1 - drift) * 38);
      })
    );

    // 9. Emissive Molten Magma Lava
    this.sets.set('lava_magma', makeLavaMagma());
  }

  public getTextureSet(id: HdosTextureId): HdosPbrTextureSet {
    return this.sets.get(id) ?? this.sets.get('stone_castle')!;
  }

  /**
   * Cached HDOS PBR Material3D with true tangent-space normal maps & glTF metallicRoughness maps!
   */
  public getPbrMaterial(
    id: HdosTextureId,
    opts?: {
      vertexColors?: boolean;
      doubleSided?: boolean;
      emissiveStrength?: number;
    }
  ): Material3D {
    const vc = opts?.vertexColors ?? true;
    const ds = opts?.doubleSided ?? false;
    const emStr = opts?.emissiveStrength ?? 1.55;
    const key = `${id}:${vc ? 1 : 0}:${ds ? 1 : 0}:${emStr}`;
    const existing = this.materials.get(key);
    if (existing) return existing;

    const set = this.getTextureSet(id);
    const isMatteSurface =
      id === 'terrain_turf_detail' ||
      id === 'swamp_moss' ||
      id === 'road_gravel_dirt' ||
      id === 'road_cobble' ||
      id === 'stone_castle' ||
      id === 'stone_white_falador' ||
      id === 'stone_cottage' ||
      id === 'stone_gothic' ||
      id === 'wall_black_knight' ||
      id === 'stucco_desert' ||
      id === 'tudor_plaster' ||
      id === 'timber_palisade' ||
      id === 'wall_log_horizontal' ||
      id === 'hedge_boxwood' ||
      id === 'cavern_rock' ||
      id === 'roof_thatch' ||
      id === 'roof_clay_tile' ||
      id === 'roof_slate';

    const sheenOpt =
      id === 'carpet_red'
        ? { color: 0xffa6a6, roughness: 0.58 }
        : id === 'carpet_blue'
          ? { color: 0xa4c8ff, roughness: 0.58 }
          : undefined;

    const clearcoatOpt =
      id === 'floor_checker' ? { factor: 0.85, roughness: 0.08 } : undefined;

    const mat = new Material3D({
      label: `HDOS_${id}`,
      baseColor: 0xffffff,
      baseColorTexture: set.baseColorTexture,
      normalTexture: set.normalTexture,
      normalScale: set.normalScale,
      metallicRoughnessTexture: set.metallicRoughnessTexture,
      roughness: set.roughness,
      metallic: set.metallic,
      specular: isMatteSurface ? { factor: 0.2 } : undefined,
      sheen: sheenOpt,
      clearcoat: clearcoatOpt,
      vertexColors: vc,
      doubleSided: ds,
      fog: true,
      emissive: set.emissiveTexture
        ? {
            color: 0xff6a1a,
            texture: set.emissiveTexture,
            strength: emStr,
          }
        : undefined,
    });

    this.materials.set(key, mat);
    if (id === 'lava_magma') {
      this.lavaMaterials.push(mat);
    }
    return mat;
  }

  public getClassicMatteMaterial(doubleSided = false): Material3D {
    const key = `classic:${doubleSided ? 1 : 0}`;
    let m = this.classicMaterials.get(key);
    if (!m) {
      m = new Material3D({
        label: `ClassicMatte_${doubleSided ? 'DS' : 'FS'}`,
        baseColor: 0xffffff,
        vertexColors: true,
        doubleSided,
        roughness: 0.98,
        metallic: 0.0,
        fog: true,
      });
      this.classicMaterials.set(key, m);
    }
    return m;
  }

  /** Scroll animated magma UVs smoothly with zero allocations for Karamja Volcano & Wilderness lava! */
  public updateAnimatedTextures(elapsedSec: number): void {
    if (this.lavaMaterials.length === 0) return;
    this.lavaUvMatrix.identity().translate(elapsedSec * 0.045, elapsedSec * 0.032);
    for (let i = 0; i < this.lavaMaterials.length; i++) {
      this.lavaMaterials[i].uvTransform = this.lavaUvMatrix;
    }
  }

  public dispose(): void {
    for (const m of this.materials.values()) m.destroy();
    for (const m of this.classicMaterials.values()) m.destroy();
    for (const set of this.sets.values()) {
      set.baseColorTexture.destroy(true);
      set.normalTexture.destroy(true);
      set.metallicRoughnessTexture.destroy(true);
      set.emissiveTexture?.destroy(true);
    }
    this.materials.clear();
    this.classicMaterials.clear();
    this.lavaMaterials.length = 0;
    this.sets.clear();
  }
}
