// Dedicated Web Worker #3: Off-Main-Thread Procedural HDOS 256x256 PBR Texture & Sobel Normal Baker
// Zero DOM / Canvas / Pixi imports — synthesizes all 25 tileable 256x256 PBR texture sets
// (sRGB BaseColor, glTF green-up Tangent-Space Normal Map, Packed MetallicRoughness, Molten Lava Emissive)
// into raw Uint8Array buffers and transfers every ArrayBuffer ZERO-COPY back to HdosTextureLibrary!

export type TextureBakeId =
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

export interface BakedTexturePayload {
  id: TextureBakeId;
  size: number;
  diff: Uint8Array;
  normal: Uint8Array;
  mr: Uint8Array;
  emissive?: Uint8Array;
  normalScale: number;
  roughness: number;
  metallic: number;
}

export interface TextureFallbackMeta {
  rgb: [number, number, number];
  roughness: number;
  metallic: number;
  normalScale: number;
  emissiveRgb?: [number, number, number];
}

export const TEXTURE_FALLBACK_META: Record<TextureBakeId, TextureFallbackMeta> = {
  stone_castle: { rgb: [142, 146, 150], roughness: 0.86, metallic: 0, normalScale: 0.9 },
  stone_white_falador: { rgb: [228, 222, 206], roughness: 0.78, metallic: 0, normalScale: 0.7 },
  stone_cottage: { rgb: [136, 126, 110], roughness: 0.9, metallic: 0, normalScale: 1.0 },
  stone_gothic: { rgb: [86, 92, 104], roughness: 0.84, metallic: 0, normalScale: 0.9 },
  wall_black_knight: { rgb: [54, 56, 62], roughness: 0.86, metallic: 0, normalScale: 1.1 },
  stucco_desert: { rgb: [236, 230, 216], roughness: 0.88, metallic: 0, normalScale: 0.42 },
  tudor_plaster: { rgb: [212, 200, 178], roughness: 0.84, metallic: 0, normalScale: 0.8 },
  timber_palisade: { rgb: [118, 90, 60], roughness: 0.88, metallic: 0, normalScale: 1.1 },
  wall_log_horizontal: { rgb: [124, 88, 56], roughness: 0.87, metallic: 0, normalScale: 1.1 },
  hedge_boxwood: { rgb: [54, 108, 42], roughness: 0.92, metallic: 0, normalScale: 1.15 },
  cavern_rock: { rgb: [112, 108, 102], roughness: 0.9, metallic: 0, normalScale: 1.15 },
  roof_clay_tile: { rgb: [168, 70, 48], roughness: 0.74, metallic: 0, normalScale: 1.15 },
  roof_slate: { rgb: [114, 124, 136], roughness: 0.66, metallic: 0, normalScale: 1.15 },
  roof_thatch: { rgb: [176, 156, 96], roughness: 0.95, metallic: 0, normalScale: 1.15 },
  road_cobble: { rgb: [132, 130, 124], roughness: 0.82, metallic: 0, normalScale: 1.1 },
  road_gravel_dirt: { rgb: [148, 134, 110], roughness: 0.92, metallic: 0, normalScale: 0.85 },
  floor_plank: { rgb: [128, 90, 54], roughness: 0.72, metallic: 0, normalScale: 0.7 },
  floor_flagstone: { rgb: [158, 159, 154], roughness: 0.76, metallic: 0, normalScale: 0.8 },
  floor_checker: { rgb: [136, 136, 138], roughness: 0.34, metallic: 0.08, normalScale: 0.35 },
  carpet_red: { rgb: [148, 36, 38], roughness: 0.94, metallic: 0, normalScale: 0.38 },
  carpet_blue: { rgb: [38, 76, 148], roughness: 0.94, metallic: 0, normalScale: 0.38 },
  terrain_turf_detail: { rgb: [228, 230, 224], roughness: 0.92, metallic: 0, normalScale: 0.75 },
  swamp_moss: { rgb: [184, 230, 214], roughness: 0.9, metallic: 0, normalScale: 0.85 },
  snow_frost: { rgb: [232, 240, 250], roughness: 0.68, metallic: 0.04, normalScale: 0.45 },
  lava_magma: { rgb: [168, 72, 24], roughness: 0.45, metallic: 0, normalScale: 0.7, emissiveRgb: [220, 96, 18] },
};

// Priority order: Lumbridge & core terrain/architecture textures bake & stream onto the GPU first (~15ms)!
export const TEXTURE_PRIORITY_ORDER: readonly TextureBakeId[] = [
  'terrain_turf_detail',
  'stone_castle',
  'road_cobble',
  'road_gravel_dirt',
  'roof_clay_tile',
  'tudor_plaster',
  'floor_plank',
  'floor_flagstone',
  'stone_cottage',
  'roof_slate',
  'roof_thatch',
  'hedge_boxwood',
  'swamp_moss',
  'stone_white_falador',
  'stucco_desert',
  'cavern_rock',
  'stone_gothic',
  'wall_black_knight',
  'timber_palisade',
  'wall_log_horizontal',
  'floor_checker',
  'carpet_red',
  'carpet_blue',
  'snow_frost',
  'lava_magma',
];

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

interface PixelOut {
  diff: Uint8Array;
  bump: Uint8Array;
  rough: Uint8Array;
  emissive?: Uint8Array;
}

function buildNormalFromHeight(bump: Uint8Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const yU = ((y - 1) & mask) * size;
    const yC = y * size;
    const yD = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const xL = (x - 1) & mask;
      const xR = (x + 1) & mask;
      const hL = bump[yC + xL] * (1 / 255);
      const hR = bump[yC + xR] * (1 / 255);
      const hU = bump[yU + x] * (1 / 255);
      const hD = bump[yD + x] * (1 / 255);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength; // glTF green-up convention
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (yC + x) << 2;
      out[o] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}

function packMrFromRoughness(rough: Uint8Array, metalByte: number, size: number): Uint8Array {
  const count = size * size;
  const out = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const o = i << 2;
    out[o] = 255;
    out[o + 1] = rough[i];
    out[o + 2] = metalByte;
    out[o + 3] = 255;
  }
  return out;
}

function bakePixelBuffers(
  id: TextureBakeId,
  opts: { bumpScale: number; roughness: number; metalness?: number; emissive?: boolean },
  painter: (u: number, v: number, out: PixelOut, pixIdx: number, rgbaIdx: number) => void
): BakedTexturePayload {
  const pixelCount = TEX_SIZE * TEX_SIZE;
  const diff = new Uint8Array(pixelCount * 4);
  const bump = new Uint8Array(pixelCount);
  const rough = new Uint8Array(pixelCount);
  const emissive = opts.emissive ? new Uint8Array(pixelCount * 4) : undefined;
  const out: PixelOut = { diff, bump, rough, emissive };

  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    const rowPix = y * TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const pixIdx = rowPix + x;
      const rgbaIdx = pixIdx << 2;
      painter(u, v, out, pixIdx, rgbaIdx);
      diff[rgbaIdx + 3] = 255;
      if (emissive) emissive[rgbaIdx + 3] = 255;
    }
  }

  const normalStrength = Math.max(0.8, Math.min(3.5, opts.bumpScale * 24));
  const metallic = opts.metalness ?? 0.0;
  const metalByte = clampByte(metallic * 255);

  return {
    id,
    size: TEX_SIZE,
    diff,
    normal: buildNormalFromHeight(bump, TEX_SIZE, normalStrength),
    mr: packMrFromRoughness(rough, metalByte, TEX_SIZE),
    emissive,
    normalScale: Math.max(0.35, Math.min(1.15, opts.bumpScale * 10)),
    roughness: opts.roughness,
    metallic,
  };
}

function bakeStoneMasonry(
  id: TextureBakeId,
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
): BakedTexturePayload {
  return bakePixelBuffers(id, { bumpScale: cfg.bumpScale, roughness: cfg.roughness }, (u, v, out, p, idx) => {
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
    out.bump[p] = clampByte(hVal);
    out.rough[p] = clampByte(rVal);
  });
}

function bakeScallopedRoof(
  id: TextureBakeId,
  baseRGB: [number, number, number],
  shadowRGB: [number, number, number],
  roughness: number,
  seed: number
): BakedTexturePayload {
  const rows = 8;
  const cols = 8;
  return bakePixelBuffers(id, { bumpScale: 0.12, roughness }, (u, v, out, p, idx) => {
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
      out.bump[p] = 35;
      out.rough[p] = 235;
    } else {
      const crown = 0.92 + (1 - Math.abs(dxCenter)) * 0.14;
      const slope = 0.86 + fy * 0.22;
      const shade = (1 + (tileRand - 0.5) * 0.22 + grain * 0.1) * upperShadow * crown * slope;
      out.diff[idx] = clampByte(baseRGB[0] * shade);
      out.diff[idx + 1] = clampByte(baseRGB[1] * shade);
      out.diff[idx + 2] = clampByte(baseRGB[2] * shade);
      out.bump[p] = clampByte(105 + fy * 115 + (1 - Math.abs(dxCenter)) * 28);
      out.rough[p] = clampByte(165 + grain * 35);
    }
  });
}

function bakeCobbleRoad(): BakedTexturePayload {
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

  return bakePixelBuffers('road_cobble', { bumpScale: 0.11, roughness: 0.82 }, (u, v, out, p, idx) => {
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
      out.bump[p] = 32;
      out.rough[p] = 245;
    } else {
      const dome = Math.min(1, (borderDist - 0.095) / 0.22);
      const shade = stoneTone[bestK] * (0.78 + dome * 0.28 + grain * 0.16);
      const tintWarm = bestK % 3 === 0 ? 1.04 : bestK % 3 === 1 ? 0.97 : 1.0;
      out.diff[idx] = clampByte(142 * shade * tintWarm);
      out.diff[idx + 1] = clampByte(140 * shade);
      out.diff[idx + 2] = clampByte((134 * shade) / tintWarm);
      out.bump[p] = clampByte(95 + dome * 145 + grain * 22);
      out.rough[p] = clampByte(185 + (1 - dome) * 45);
    }
  });
}

function bakeLavaMagma(): BakedTexturePayload {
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

  return bakePixelBuffers('lava_magma', { bumpScale: 0.07, roughness: 0.45, emissive: true }, (u, v, out, p, idx) => {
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
    out.bump[p] = clampByte(220 - glow * 165);
    out.rough[p] = clampByte(225 - glow * 160);
    if (out.emissive) {
      out.emissive[idx] = clampByte(glow * 255);
      out.emissive[idx + 1] = clampByte(Math.pow(glow, 1.5) * 215);
      out.emissive[idx + 2] = clampByte(Math.pow(glow, 3.2) * 95);
    }
  });
}

function bakeCarpet(id: 'carpet_red' | 'carpet_blue', rgb: [number, number, number], seed: number): BakedTexturePayload {
  return bakePixelBuffers(id, { bumpScale: 0.038, roughness: 0.94 }, (u, v, out, p, idx) => {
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
    out.bump[p] = clampByte(124 + (warp - weft) * 420 + motif * 28);
    out.rough[p] = clampByte(238 - motif * 28);
  });
}

export function bakeSingleTexture(id: TextureBakeId): BakedTexturePayload {
  switch (id) {
    case 'stone_castle':
      return bakeStoneMasonry('stone_castle', {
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
      });
    case 'stone_white_falador':
      return bakeStoneMasonry('stone_white_falador', {
        rows: 8,
        cols: 4,
        baseRGB: [236, 230, 214],
        mortarRGB: [158, 150, 134],
        mortarW: 0.04,
        colorVar: 0.12,
        bumpScale: 0.07,
        roughness: 0.78,
        seed: 103,
      });
    case 'stone_cottage':
      return bakeStoneMasonry('stone_cottage', {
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
      });
    case 'stone_gothic':
      return bakeStoneMasonry('stone_gothic', {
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
      });
    case 'wall_black_knight':
      return bakeStoneMasonry('wall_black_knight', {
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
      });
    case 'stucco_desert':
      return bakePixelBuffers('stucco_desert', { bumpScale: 0.042, roughness: 0.88 }, (u, v, out, p, idx) => {
        const fbm = tileFbm(u, v, 8, 211);
        const band = Math.sin(v * Math.PI * 8) * 0.025;
        const micro = (tileNoise(u * 32, v * 32, 32, 223) - 0.5) * 0.045;
        const s = 0.96 + (fbm - 0.5) * 0.1 + band + micro;
        out.diff[idx] = clampByte(246 * s);
        out.diff[idx + 1] = clampByte(240 * s);
        out.diff[idx + 2] = clampByte(226 * s);
        out.bump[p] = clampByte(128 + (fbm - 0.5) * 85 + micro * 150);
        out.rough[p] = clampByte(222 + (fbm - 0.5) * 28);
      });
    case 'tudor_plaster':
      return bakePixelBuffers('tudor_plaster', { bumpScale: 0.08, roughness: 0.84 }, (u, v, out, p, idx) => {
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
          out.bump[p] = clampByte(208 + woodGrain * 45);
          out.rough[p] = clampByte(195 + woodGrain * 30);
        } else {
          const s = 0.95 + (fbm - 0.5) * 0.14;
          out.diff[idx] = clampByte(236 * s);
          out.diff[idx + 1] = clampByte(228 * s);
          out.diff[idx + 2] = clampByte(210 * s);
          out.bump[p] = clampByte(105 + (fbm - 0.5) * 65);
          out.rough[p] = 224;
        }
      });
    case 'timber_palisade':
      return bakePixelBuffers('timber_palisade', { bumpScale: 0.11, roughness: 0.88 }, (u, v, out, p, idx) => {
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
          out.bump[p] = 25;
          out.rough[p] = 245;
        } else {
          const s = 0.72 + cyl * 0.36 + (rand - 0.5) * 0.2 + bark * 0.18;
          out.diff[idx] = clampByte(132 * s);
          out.diff[idx + 1] = clampByte(100 * s);
          out.diff[idx + 2] = clampByte(66 * s);
          out.bump[p] = clampByte(65 + cyl * 165 + bark * 35);
          out.rough[p] = clampByte(215 + bark * 25);
        }
      });
    case 'wall_log_horizontal':
      return bakePixelBuffers('wall_log_horizontal', { bumpScale: 0.11, roughness: 0.87 }, (u, v, out, p, idx) => {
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
          out.bump[p] = 24;
          out.rough[p] = 244;
        } else {
          const s = 0.72 + cyl * 0.36 + (rand - 0.5) * 0.18 + bark * 0.18;
          out.diff[idx] = clampByte(138 * s);
          out.diff[idx + 1] = clampByte(98 * s);
          out.diff[idx + 2] = clampByte(62 * s);
          out.bump[p] = clampByte(65 + cyl * 165 + bark * 35);
          out.rough[p] = clampByte(214 + bark * 24);
        }
      });
    case 'hedge_boxwood':
      return bakePixelBuffers('hedge_boxwood', { bumpScale: 0.13, roughness: 0.92 }, (u, v, out, p, idx) => {
        const leaf1 = tileNoise(u * 36, v * 36, 36, 307);
        const leaf2 = tileNoise(u * 18, v * 18, 18, 313);
        const broad = tileFbm(u, v, 6, 319);
        const m = 0.62 + leaf1 * 0.34 + leaf2 * 0.22 + (broad - 0.5) * 0.16;
        out.diff[idx] = clampByte(58 * m);
        out.diff[idx + 1] = clampByte(116 * m);
        out.diff[idx + 2] = clampByte(44 * m);
        out.bump[p] = clampByte(55 + leaf1 * 135 + leaf2 * 60);
        out.rough[p] = clampByte(224 + (1 - leaf1) * 26);
      });
    case 'cavern_rock':
      return bakePixelBuffers('cavern_rock', { bumpScale: 0.14, roughness: 0.9 }, (u, v, out, p, idx) => {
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
        out.bump[p] = clampByte((72 + ridge * 155 + (f2 - 0.5) * 45) * crack);
        out.rough[p] = 226;
      });
    case 'roof_clay_tile':
      return bakeScallopedRoof('roof_clay_tile', [184, 76, 52], [82, 30, 22], 0.74, 311);
    case 'roof_slate':
      return bakeScallopedRoof('roof_slate', [124, 134, 146], [52, 58, 66], 0.66, 317);
    case 'roof_thatch':
      return bakePixelBuffers('roof_thatch', { bumpScale: 0.13, roughness: 0.95 }, (u, v, out, p, idx) => {
        const reed = tileNoise(u * 64, v * 8, 64, 331);
        const bundle = tileFbm(u * 2, v, 8, 337);
        const tier = (v * 5) % 1;
        const tierShadow = tier < 0.12 ? 0.74 + (tier / 0.12) * 0.26 : 1.0;
        const s = (0.78 + reed * 0.34 + (bundle - 0.5) * 0.22) * tierShadow;
        out.diff[idx] = clampByte(192 * s);
        out.diff[idx + 1] = clampByte(170 * s);
        out.diff[idx + 2] = clampByte(104 * s);
        out.bump[p] = clampByte(55 + reed * 155 + tier * 40);
        out.rough[p] = 240;
      });
    case 'road_cobble':
      return bakeCobbleRoad();
    case 'road_gravel_dirt':
      return bakePixelBuffers('road_gravel_dirt', { bumpScale: 0.085, roughness: 0.92 }, (u, v, out, p, idx) => {
        const fbm = tileFbm(u, v, 10, 419);
        const pebble = tileNoise(u * 40, v * 40, 40, 431);
        const speck = pebble > 0.78 ? 1.18 : pebble < 0.15 ? 0.82 : 1.0;
        const s = (0.86 + (fbm - 0.5) * 0.26) * speck;
        out.diff[idx] = clampByte(156 * s);
        out.diff[idx + 1] = clampByte(142 * s);
        out.diff[idx + 2] = clampByte(116 * s);
        out.bump[p] = clampByte(105 + (fbm - 0.5) * 75 + (pebble > 0.78 ? 75 : 0));
        out.rough[p] = 232;
      });
    case 'floor_plank':
      return bakePixelBuffers('floor_plank', { bumpScale: 0.07, roughness: 0.72 }, (u, v, out, p, idx) => {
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
          out.bump[p] = isNail ? 80 : 30;
          out.rough[p] = 235;
        } else {
          const s = 0.88 + (plankRand - 0.5) * 0.22 + grain * 0.18;
          out.diff[idx] = clampByte(140 * s);
          out.diff[idx + 1] = clampByte(98 * s);
          out.diff[idx + 2] = clampByte(58 * s);
          out.bump[p] = clampByte(155 + grain * 55);
          out.rough[p] = clampByte(172 + grain * 30);
        }
      });
    case 'floor_flagstone':
      return bakeStoneMasonry('floor_flagstone', {
        rows: 4,
        cols: 4,
        baseRGB: [170, 171, 166],
        mortarRGB: [78, 80, 84],
        mortarW: 0.04,
        colorVar: 0.18,
        bumpScale: 0.08,
        roughness: 0.76,
        seed: 461,
      });
    case 'floor_checker':
      return bakePixelBuffers('floor_checker', { bumpScale: 0.025, roughness: 0.34, metalness: 0.08 }, (u, v, out, p, idx) => {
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
          out.bump[p] = 70;
          out.rough[p] = 210;
        } else if (isWhite) {
          const s = 0.96 + vein * 0.1;
          out.diff[idx] = clampByte(240 * s);
          out.diff[idx + 1] = clampByte(238 * s);
          out.diff[idx + 2] = clampByte(232 * s);
          out.bump[p] = 185;
          out.rough[p] = 88;
        } else {
          const s = 1 + vein * 0.25;
          out.diff[idx] = clampByte(34 * s);
          out.diff[idx + 1] = clampByte(38 * s);
          out.diff[idx + 2] = clampByte(44 * s);
          out.bump[p] = 185;
          out.rough[p] = 82;
        }
      });
    case 'carpet_red':
      return bakeCarpet('carpet_red', [148, 30, 34], 503);
    case 'carpet_blue':
      return bakeCarpet('carpet_blue', [34, 72, 148], 509);
    case 'terrain_turf_detail':
      return bakePixelBuffers('terrain_turf_detail', { bumpScale: 0.075, roughness: 0.92 }, (u, v, out, p, idx) => {
        const broad = tileFbm(u, v, 6, 541);
        const blade = tileNoise(u * 44, v * 44, 44, 547);
        const streak = tileNoise(u * 24, v * 64, 64, 557);
        const mod = 0.84 + broad * 0.18 + (blade - 0.5) * 0.14 + (streak - 0.5) * 0.08;
        const val = clampByte(242 * mod);
        out.diff[idx] = val;
        out.diff[idx + 1] = clampByte(val * 1.01);
        out.diff[idx + 2] = clampByte(val * 0.98);
        out.bump[p] = clampByte(90 + blade * 110 + streak * 55);
        out.rough[p] = clampByte(224 + (1 - blade) * 26);
      });
    case 'swamp_moss':
      return bakePixelBuffers('swamp_moss', { bumpScale: 0.085, roughness: 0.9 }, (u, v, out, p, idx) => {
        const broad = tileFbm(u, v, 6, 563);
        const tuft = tileNoise(u * 40, v * 40, 40, 569);
        const slick = tileFbm(u * 2, v * 2, 10, 577);
        const mod = 0.8 + broad * 0.24 + (tuft - 0.5) * 0.16;
        out.diff[idx] = clampByte(192 * mod);
        out.diff[idx + 1] = clampByte(242 * mod);
        out.diff[idx + 2] = clampByte(226 * mod);
        out.bump[p] = clampByte(88 + tuft * 115 + (broad - 0.5) * 45);
        out.rough[p] = clampByte(slick > 0.65 ? 168 : 226 + (1 - tuft) * 24);
      });
    case 'snow_frost':
      return bakePixelBuffers('snow_frost', { bumpScale: 0.045, roughness: 0.68, metalness: 0.04 }, (u, v, out, p, idx) => {
        const drift = tileFbm(u * 1.5, v * 0.8, 6, 613);
        const sparkle = tileNoise(u * 64, v * 64, 64, 617);
        const glint = sparkle > 0.94 ? 1.07 : 1.0;
        const mod = (0.91 + drift * 0.14) * glint;
        out.diff[idx] = clampByte(234 * mod);
        out.diff[idx + 1] = clampByte(242 * mod);
        out.diff[idx + 2] = clampByte(252 * mod);
        out.bump[p] = clampByte(108 + drift * 96 + (sparkle - 0.5) * 35);
        out.rough[p] = clampByte(sparkle > 0.94 ? 72 : 178 + (1 - drift) * 38);
      });
    case 'lava_magma':
      return bakeLavaMagma();
  }
}

// Worker runtime handler (runs ONLY inside DedicatedWorkerGlobalScope — never on main thread / Node / Bun import!)
const workerScope =
  typeof self !== 'undefined' && typeof document === 'undefined' && typeof (self as { postMessage?: unknown }).postMessage === 'function'
    ? (self as unknown as {
        onmessage: ((ev: MessageEvent<{ type: string; ids?: TextureBakeId[] }>) => void) | null;
        postMessage(msg: unknown, transfer?: Transferable[]): void;
      })
    : null;

if (workerScope) {
  workerScope.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || (msg.type !== 'bake_all' && msg.type !== 'bake')) return;
    const ids = msg.ids && msg.ids.length > 0 ? msg.ids : TEXTURE_PRIORITY_ORDER;
    for (let i = 0; i < ids.length; i++) {
      const payload = bakeSingleTexture(ids[i]);
      const transfers: Transferable[] = [payload.diff.buffer, payload.normal.buffer, payload.mr.buffer];
      if (payload.emissive) transfers.push(payload.emissive.buffer);
      workerScope.postMessage({ type: 'baked', payload }, transfers);
    }
    workerScope.postMessage({ type: 'done' });
  };
}
