// PixiJS 3D (@pixi/3d) HDOS PBR Material Factories, Procedural Geometry Builders,
// Dual WGSL+GLSL ShaderBits, Verified Bone-Socketing & Animation Cross-Fader Utilities.

import { CanvasSource, Texture } from 'pixi.js';
import {
  ConeGeometry,
  Container3D,
  CubeGeometry,
  CylinderGeometry,
  FlatMaterial,
  Geometry3D,
  IcosahedronGeometry,
  Material3D,
  Matrix4,
  Model3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
  getAttributeData,
  srgbToLinear,
} from '@pixi/3d';
import type {
  AlphaMode,
  AnimationPlayer,
  AnimationState,
  BaseMaterial3D,
  ShaderBit,
  Skeleton,
} from '@pixi/3d';
import type { GraphicsQuality } from '../../../shared/index.js';

export type { GraphicsQuality };

// =========================================================================
// 1. FAST ZERO-GC COLOR & LINEAR CONVERSION UTILITIES
// =========================================================================

export function hexToRgbNumber(hex: string | number): number {
  if (typeof hex === 'number') return hex & 0xffffff;
  const cleaned = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed & 0xffffff : 0xffffff;
}

export function hexToSrgbTuple(
  hex: string | number,
  out: [number, number, number] = [1, 1, 1]
): [number, number, number] {
  const n = hexToRgbNumber(hex);
  out[0] = ((n >> 16) & 0xff) / 255;
  out[1] = ((n >> 8) & 0xff) / 255;
  out[2] = (n & 0xff) / 255;
  return out;
}

export function hexToLinearTuple(
  hex: string | number,
  out: [number, number, number] = [1, 1, 1]
): [number, number, number] {
  const n = hexToRgbNumber(hex);
  out[0] = srgbToLinear(((n >> 16) & 0xff) / 255);
  out[1] = srgbToLinear(((n >> 8) & 0xff) / 255);
  out[2] = srgbToLinear((n & 0xff) / 255);
  return out;
}

export function rgbTupleToHex(rgb: readonly [number, number, number]): number {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
  return (r << 16) | (g << 8) | b;
}

export function lerpRgbTuple(
  cur: [number, number, number],
  tgt: readonly [number, number, number],
  alpha: number
): void {
  cur[0] += (tgt[0] - cur[0]) * alpha;
  cur[1] += (tgt[1] - cur[1]) * alpha;
  cur[2] += (tgt[2] - cur[2]) * alpha;
}

// =========================================================================
// 2. DUAL-BACKEND (WGSL + GLSL ES 3.0) SHARED SHADER BITS
// =========================================================================

/**
 * Per-instance linear RGBA tint ShaderBit for BatchedMesh3D
 * (used by Tier-2 256-player crowd & GroundScatterRenderer's 16,100 foliage slots!).
 * Recomputes PBR fresnelF0 after tinting albedo so metallic Tier-2 gear reflects its true metal color!
 */
export const osrsInstanceTintBit: ShaderBit = {
  name: 'osrsInstanceTint',
  bindings: { instance: { tint: 'vec4<f32>' } },
  gpu: {
    fragment: {
      material: '{ albedo *= instance.tint.rgb; fresnelF0 = mix(vec3<f32>(0.04), albedo, metallic); }',
    },
  },
  gl: {
    fragment: {
      material: '{ albedo *= instance.tint.rgb; fresnelF0 = mix(vec3(0.04), albedo, metallic); }',
    },
  },
};

/**
 * Per-instance linear RGBA tint + saturation factor (`tint.a` in 0..1) for WorldPropRenderer's BatchedMesh3D pool:
 * - `tint.a = 1.0`: preserves full original vertex hue before multiplying by `tint.rgb` (trees, flowers, temperate stone).
 * - `tint.a = 0.0`: desaturates vertex albedo to neutral luminance first so Wilderness basalt / desert sandstone
 *   rocks and weathered castle stonework never leak green moss caps or bluish plaster tint!
 */
export const osrsPropInstanceTintBit: ShaderBit = {
  name: 'osrsPropInstanceTint',
  bindings: { instance: { tint: 'vec4<f32>' } },
  gpu: {
    fragment: {
      material:
        '{ let luma = dot(albedo, vec3<f32>(0.2126, 0.7152, 0.0722)); albedo = mix(vec3<f32>(luma), albedo, instance.tint.a) * instance.tint.rgb; fresnelF0 = mix(vec3<f32>(0.04), albedo, metallic); }',
    },
  },
  gl: {
    fragment: {
      material:
        '{ float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722)); albedo = mix(vec3(luma), albedo, instance.tint.a) * instance.tint.rgb; fresnelF0 = mix(vec3(0.04), albedo, metallic); }',
    },
  },
};

/**
 * Zero-CPU-cost GPU gentle breeze sway ShaderBit for GrassTufts / Reeds / Ferns.
 * Level 'shape' ensures depth/shadows stay aligned if castShadow is ever toggled.
 */
export const osrsFoliageSwayBit: ShaderBit = {
  name: 'osrsFoliageSway',
  level: 'shape',
  gpu: {
    vertex: {
      beforeTransform: /* wgsl */ `{
  let sway = sin(global.uTime * 1.9 + modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.5) * 0.065;
  position.x += sway * max(position.y, 0.0);
}`,
    },
  },
  gl: {
    vertex: {
      beforeTransform: /* glsl */ `{
  float sway = sin(uTime * 1.9 + modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.5) * 0.065;
  position.x += sway * max(position.y, 0.0);
}`,
    },
  },
};

/**
 * Zero-CPU-cost GPU gentle breeze sway for 3D trees & tall canopies inside BatchedMesh3D:
 * trunks stay 100% planted below y=0.9m while crowns sway organically in the wind!
 */
export const osrsTreeSwayBit: ShaderBit = {
  name: 'osrsTreeSway',
  level: 'shape',
  gpu: {
    vertex: {
      beforeTransform: /* wgsl */ `{
  let lift = max(position.y - 0.9, 0.0);
  let phase = modelMatrix[3].x * 0.43 + modelMatrix[3].z * 0.37;
  let sx = sin(global.uTime * 1.35 + phase) * 0.032 + sin(global.uTime * 2.4 + phase * 1.7) * 0.011;
  let sz = cos(global.uTime * 1.15 + phase * 1.3) * 0.024;
  position.x += sx * lift;
  position.z += sz * lift;
}`,
    },
  },
  gl: {
    vertex: {
      beforeTransform: /* glsl */ `{
  float lift = max(position.y - 0.9, 0.0);
  float phase = modelMatrix[3].x * 0.43 + modelMatrix[3].z * 0.37;
  float sx = sin(uTime * 1.35 + phase) * 0.032 + sin(uTime * 2.4 + phase * 1.7) * 0.011;
  float sz = cos(uTime * 1.15 + phase * 1.3) * 0.024;
  position.x += sx * lift;
  position.z += sz * lift;
}`,
    },
  },
};

/**
 * Zero-CPU-cost GPU cloth flutter for castle banners, town flags & hanging tapestries!
 */
export const osrsBannerWaveBit: ShaderBit = {
  name: 'osrsBannerWave',
  level: 'shape',
  gpu: {
    vertex: {
      beforeTransform: /* wgsl */ `{
  let phase = modelMatrix[3].x * 0.6 + modelMatrix[3].z * 0.6;
  let flutter = sin(global.uTime * 3.4 + position.y * 2.6 + phase) * 0.055;
  let weight = smoothstep(0.25, 1.35, position.y);
  position.z += flutter * weight;
  position.x += cos(global.uTime * 2.2 + position.y * 1.8 + phase) * 0.022 * weight;
}`,
    },
  },
  gl: {
    vertex: {
      beforeTransform: /* glsl */ `{
  float phase = modelMatrix[3].x * 0.6 + modelMatrix[3].z * 0.6;
  float flutter = sin(uTime * 3.4 + position.y * 2.6 + phase) * 0.055;
  float weight = smoothstep(0.25, 1.35, position.y);
  position.z += flutter * weight;
  position.x += cos(uTime * 2.2 + position.y * 1.8 + phase) * 0.022 * weight;
}`,
    },
  },
};

/**
 * Zero-CPU-cost GPU flickering flame dance for static standing braziers, torches & campfires!
 */
export const osrsFlameDanceBit: ShaderBit = {
  name: 'osrsFlameDance',
  level: 'shape',
  gpu: {
    vertex: {
      beforeTransform: /* wgsl */ `{
  let phase = modelMatrix[3].x * 1.3 + modelMatrix[3].z * 1.7;
  let flick = sin(global.uTime * 11.5 + phase + position.y * 5.0) * 0.045;
  let fz = cos(global.uTime * 9.2 + phase * 1.4 + position.y * 4.2) * 0.038;
  let rise = sin(global.uTime * 14.0 + phase) * 0.05;
  position.x += flick;
  position.z += fz;
  position.y += rise * max(position.y - 0.15, 0.0) * 0.25;
}`,
    },
  },
  gl: {
    vertex: {
      beforeTransform: /* glsl */ `{
  float phase = modelMatrix[3].x * 1.3 + modelMatrix[3].z * 1.7;
  float flick = sin(uTime * 11.5 + phase + position.y * 5.0) * 0.045;
  float fz = cos(uTime * 9.2 + phase * 1.4 + position.y * 4.2) * 0.038;
  float rise = sin(uTime * 14.0 + phase) * 0.05;
  position.x += flick;
  position.z += fz;
  position.y += rise * max(position.y - 0.15, 0.0) * 0.25;
}`,
    },
  },
};

// =========================================================================
// 3. PROCEDURAL GEOMETRY3D BUFFER BUILDERS (4-FLOAT LINEAR RGBA COLORS!)
// =========================================================================

export interface RawMeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Always 4-float LINEAR RGBA per vertex for @pixi/3d Geometry3D! */
  colors: Float32Array;
  indices: Uint16Array | Uint32Array;
}

export function extractRawBuffers(geo: Geometry3D): RawMeshBuffers {
  const rawPos = geo.attributes.aPosition ? getAttributeData(geo, 'aPosition', 3) : new Float32Array(0);
  const vertCount = Math.floor(rawPos.length / 3);

  let normals: Float32Array;
  if (geo.attributes.aNormal) {
    normals = getAttributeData(geo, 'aNormal', 3);
  } else {
    normals = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) normals[i * 3 + 1] = 1;
  }

  let uvs: Float32Array;
  if (geo.attributes.aUV) {
    uvs = getAttributeData(geo, 'aUV', 2);
  } else {
    uvs = new Float32Array(vertCount * 2);
  }

  let colors: Float32Array;
  if (geo.attributes.aColor) {
    colors = getAttributeData(geo, 'aColor', 4);
  } else {
    colors = new Float32Array(vertCount * 4);
    colors.fill(1);
  }

  let indices: Uint16Array | Uint32Array;
  const idxBuf = geo.indexBuffer;
  if (idxBuf && idxBuf.data) {
    const src = idxBuf.data;
    if (src instanceof Uint32Array) {
      indices = new Uint32Array(src);
    } else if (src instanceof Uint16Array) {
      indices = new Uint16Array(src);
    } else {
      indices = vertCount > 65535 ? new Uint32Array(src.length) : new Uint16Array(src.length);
      for (let i = 0; i < src.length; i++) indices[i] = src[i];
    }
  } else {
    indices = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
    for (let i = 0; i < vertCount; i++) indices[i] = i;
  }

  return { positions: rawPos, normals, uvs, colors, indices };
}

export function transformRawBuffers(
  buf: RawMeshBuffers,
  opts: {
    tx?: number;
    ty?: number;
    tz?: number;
    rx?: number;
    ry?: number;
    rz?: number;
    sx?: number;
    sy?: number;
    sz?: number;
    matrix?: Matrix4;
  }
): RawMeshBuffers {
  let m: Matrix4;
  if (opts.matrix) {
    m = opts.matrix;
  } else {
    const q = new Quaternion().setFromEuler({ x: opts.rx ?? 0, y: opts.ry ?? 0, z: opts.rz ?? 0 });
    m = new Matrix4().compose(
      new Vector3(opts.tx ?? 0, opts.ty ?? 0, opts.tz ?? 0),
      q,
      new Vector3(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1)
    );
  }

  const e = m.elements;
  const pos = buf.positions;
  const norm = buf.normals;
  const vertCount = pos.length / 3;

  // Compute inverse-transpose upper-3x3 for normals so non-uniform scales stay shaded cleanly
  const a00 = e[0], a01 = e[4], a02 = e[8];
  const a10 = e[1], a11 = e[5], a12 = e[9];
  const a20 = e[2], a21 = e[6], a22 = e[10];
  const c00 = a11 * a22 - a12 * a21;
  const c01 = -(a10 * a22 - a12 * a20);
  const c02 = a10 * a21 - a11 * a20;
  const c10 = -(a01 * a22 - a02 * a21);
  const c11 = a00 * a22 - a02 * a20;
  const c12 = -(a00 * a21 - a01 * a20);
  const c20 = a01 * a12 - a02 * a11;
  const c21 = -(a00 * a12 - a02 * a10);
  const c22 = a00 * a11 - a01 * a10;
  const det = a00 * c00 + a01 * c01 + a02 * c02;
  const hasInv = Math.abs(det) > 1e-8;
  const invDet = hasInv ? 1 / det : 1;

  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const x = pos[o];
    const y = pos[o + 1];
    const z = pos[o + 2];
    pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
    pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];

    const nx = norm[o];
    const ny = norm[o + 1];
    const nz = norm[o + 2];
    let tnx: number;
    let tny: number;
    let tnz: number;
    if (hasInv) {
      tnx = (c00 * nx + c01 * ny + c02 * nz) * invDet;
      tny = (c10 * nx + c11 * ny + c12 * nz) * invDet;
      tnz = (c20 * nx + c21 * ny + c22 * nz) * invDet;
    } else {
      tnx = a00 * nx + a01 * ny + a02 * nz;
      tny = a10 * nx + a11 * ny + a12 * nz;
      tnz = a20 * nx + a21 * ny + a22 * nz;
    }
    const len = Math.hypot(tnx, tny, tnz) || 1;
    norm[o] = tnx / len;
    norm[o + 1] = tny / len;
    norm[o + 2] = tnz / len;
  }

  return buf;
}

const _linScratch: [number, number, number] = [1, 1, 1];

/**
 * Fill a RawMeshBuffers' 4-float LINEAR RGBA vertex colors with a vertical HDOS AO gradient.
 */
export function applyVerticalGradientToBuffers(
  buf: RawMeshBuffers,
  hex: string,
  topLift = 0.1,
  bottomDarken = 0.14
): RawMeshBuffers {
  const pos = buf.positions;
  const count = pos.length / 3;
  if (count === 0) return buf;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const y = pos[i * 3 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.001, maxY - minY);
  hexToLinearTuple(hex, _linScratch);
  const rBase = _linScratch[0];
  const gBase = _linScratch[1];
  const bBase = _linScratch[2];

  const col = buf.colors;
  for (let i = 0; i < count; i++) {
    const t = Math.max(0, Math.min(1, (pos[i * 3 + 1] - minY) / span));
    const mult = 1 - bottomDarken + (bottomDarken + topLift) * t;
    const o = i * 4;
    col[o] = Math.min(1, rBase * mult);
    col[o + 1] = Math.min(1, gBase * mult);
    col[o + 2] = Math.min(1, bBase * mult);
    col[o + 3] = 1;
  }
  return buf;
}

/**
 * Multiply existing linear vertex colors by a tint hex (useful when baking static GLB meshes).
 */
export function multiplyBuffersColor(buf: RawMeshBuffers, hex: string | number): RawMeshBuffers {
  hexToLinearTuple(hex, _linScratch);
  const r = _linScratch[0];
  const g = _linScratch[1];
  const b = _linScratch[2];
  const col = buf.colors;
  for (let i = 0; i < col.length; i += 4) {
    col[i] *= r;
    col[i + 1] *= g;
    col[i + 2] *= b;
  }
  return buf;
}

export function mergeRawBuffers(parts: readonly RawMeshBuffers[]): RawMeshBuffers {
  let totalVerts = 0;
  let totalIdx = 0;
  for (let i = 0; i < parts.length; i++) {
    totalVerts += parts[i].positions.length / 3;
    totalIdx += parts[i].indices.length;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 4);
  const indices = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (let p = 0; p < parts.length; p++) {
    const src = parts[p];
    const vCount = src.positions.length / 3;
    positions.set(src.positions, vOffset * 3);
    normals.set(src.normals, vOffset * 3);
    uvs.set(src.uvs, vOffset * 2);
    colors.set(src.colors, vOffset * 4);
    for (let k = 0; k < src.indices.length; k++) {
      indices[iOffset + k] = src.indices[k] + vOffset;
    }
    vOffset += vCount;
    iOffset += src.indices.length;
  }

  return { positions, normals, uvs, colors, indices };
}

export function buffersToGeometry3D(
  buf: RawMeshBuffers,
  opts?: { quantizeNormals?: boolean; extraBits?: readonly ShaderBit[] }
): Geometry3D {
  return new Geometry3D({
    positions: buf.positions,
    normals: buf.normals,
    uvs: buf.uvs,
    colors: buf.colors,
    indices: buf.indices,
    quantizeNormals: opts?.quantizeNormals ?? true,
    extraBits: opts?.extraBits,
  });
}

export function createPrimitiveBuffers(
  kind: 'cube' | 'cylinder' | 'cone' | 'icosahedron' | 'plane',
  params: {
    width?: number;
    height?: number;
    depth?: number;
    radius?: number;
    radiusTop?: number;
    radiusBottom?: number;
    radialSegments?: number;
    detail?: number;
    tx?: number;
    ty?: number;
    tz?: number;
    rx?: number;
    ry?: number;
    rz?: number;
    sx?: number;
    sy?: number;
    sz?: number;
    hex?: string;
    topLift?: number;
    bottomDarken?: number;
  }
): RawMeshBuffers {
  let temp: Geometry3D;
  if (kind === 'cube') {
    temp = new CubeGeometry({
      width: params.width ?? 1,
      height: params.height ?? 1,
      depth: params.depth ?? 1,
    });
  } else if (kind === 'cylinder') {
    temp = new CylinderGeometry({
      radiusTop: params.radiusTop ?? params.radius ?? 0.5,
      radiusBottom: params.radiusBottom ?? params.radius ?? 0.5,
      height: params.height ?? 1,
      radialSegments: params.radialSegments ?? 8,
    });
  } else if (kind === 'cone') {
    temp = new ConeGeometry({
      radius: params.radius ?? 0.5,
      height: params.height ?? 1,
      radialSegments: params.radialSegments ?? 6,
    });
  } else if (kind === 'icosahedron') {
    temp = new IcosahedronGeometry({
      radius: params.radius ?? 0.5,
      detail: params.detail ?? 0,
    });
  } else {
    temp = new PlaneGeometry({
      width: params.width ?? 1,
      height: params.height ?? 1,
    });
  }

  const raw = extractRawBuffers(temp);
  temp.destroy();

  if (
    params.tx ||
    params.ty ||
    params.tz ||
    params.rx ||
    params.ry ||
    params.rz ||
    (params.sx !== undefined && params.sx !== 1) ||
    (params.sy !== undefined && params.sy !== 1) ||
    (params.sz !== undefined && params.sz !== 1)
  ) {
    transformRawBuffers(raw, params);
  }
  if (params.hex) {
    applyVerticalGradientToBuffers(raw, params.hex, params.topLift ?? 0.1, params.bottomDarken ?? 0.14);
  }
  return raw;
}

// =========================================================================
// 4. HDOS PBR & CLASSIC MATTE MATERIAL FACTORIES
// =========================================================================

export function createHdosPbrMaterial(opts?: {
  label?: string;
  baseColor?: string | number;
  vertexColors?: boolean;
  flatShading?: boolean;
  doubleSided?: boolean;
  alphaMode?: AlphaMode;
  alpha?: number;
  roughness?: number;
  metallic?: number;
  fog?: boolean;
  emissiveColor?: string | number;
  emissiveStrength?: number;
  extraBits?: readonly ShaderBit[];
}): Material3D {
  const roughness = Math.max(0.22, Math.min(0.98, opts?.roughness ?? 0.86));
  const metallic = Math.max(0, Math.min(1, opts?.metallic ?? 0.0));
  const hasEmissive = opts?.emissiveColor !== undefined || (opts?.emissiveStrength ?? 0) > 0;
  return new Material3D({
    label: opts?.label,
    baseColor: opts?.baseColor !== undefined ? hexToRgbNumber(opts.baseColor) : 0xffffff,
    vertexColors: opts?.vertexColors ?? true,
    flatShading: opts?.flatShading ?? false,
    doubleSided: opts?.doubleSided ?? false,
    alphaMode: opts?.alphaMode ?? 'opaque',
    alpha: opts?.alpha ?? 1.0,
    roughness,
    metallic,
    fog: opts?.fog ?? true,
    emissive: hasEmissive
      ? {
          color: opts?.emissiveColor !== undefined ? hexToRgbNumber(opts.emissiveColor) : 0x000000,
          strength: opts?.emissiveStrength ?? 1.0,
        }
      : undefined,
    extraBits: opts?.extraBits,
  });
}

export function createUnlitMaterial(opts?: {
  label?: string;
  baseColor?: string | number;
  vertexColors?: boolean;
  doubleSided?: boolean;
  alphaMode?: AlphaMode;
  alpha?: number;
  fog?: boolean;
  depthMask?: boolean;
  extraBits?: readonly ShaderBit[];
}): FlatMaterial {
  const mat = new FlatMaterial({
    label: opts?.label,
    baseColor: opts?.baseColor !== undefined ? hexToRgbNumber(opts.baseColor) : 0xffffff,
    vertexColors: opts?.vertexColors ?? false,
    doubleSided: opts?.doubleSided ?? false,
    alphaMode: opts?.alphaMode ?? 'opaque',
    alpha: opts?.alpha ?? 1.0,
    fog: opts?.fog ?? true,
    extraBits: opts?.extraBits,
  });
  if (opts?.depthMask === false) {
    mat.state.depthMask = false;
  }
  return mat;
}

/**
 * Clamp loaded glTF PBR material roughness cleanly while keeping metallic sheen & emissives intact.
 */
export function normalizeGltfMaterial(mat: BaseMaterial3D): void {
  if (mat instanceof Material3D) {
    mat.roughness = Math.max(0.22, Math.min(0.96, mat.roughness));
  }
}

// =========================================================================
// 5. SHARED BLOB SHADOW & SOFT PARTICLE RESOURCES
// =========================================================================

let cachedShadowGeo: Geometry3D | null = null;
let cachedShadowMat: FlatMaterial | null = null;
let cachedParticleTex: Texture | null = null;

export function getBlobShadowResources(): {
  geometry: Geometry3D;
  material: FlatMaterial;
} {
  if (!cachedShadowGeo) {
    const raw = createPrimitiveBuffers('plane', { width: 1, height: 1, rx: -Math.PI * 0.5 });
    cachedShadowGeo = buffersToGeometry3D(raw);
  }
  if (!cachedShadowMat) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2 - 2);
      grad.addColorStop(0, 'rgba(12, 12, 10, 0.42)');
      grad.addColorStop(0.65, 'rgba(12, 12, 10, 0.2)');
      grad.addColorStop(1, 'rgba(12, 12, 10, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new Texture({
      source: new CanvasSource({
        resource: canvas,
        autoGenerateMipmaps: true,
      }),
    });
    cachedShadowMat = new FlatMaterial({
      label: 'OSRS_BlobShadow',
      baseColorTexture: tex,
      alphaMode: 'blend',
      fog: true,
    });
    cachedShadowMat.state.depthMask = false;
  }
  return { geometry: cachedShadowGeo, material: cachedShadowMat };
}

export function getSoftParticleTexture(): Texture {
  if (!cachedParticleTex) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2 - 1);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    cachedParticleTex = new Texture({
      source: new CanvasSource({
        resource: canvas,
        autoGenerateMipmaps: true,
      }),
    });
  }
  return cachedParticleTex;
}

// =========================================================================
// 6. VERIFIED HUMAN RIG BONE SOCKETING & ANIMATION CROSS-FADER
// =========================================================================

export const OSRS_SOCKET_NAMES = ['Head', 'Chest', 'Pelvis', 'Weapon_R', 'Shield_L', 'Cape_Back'] as const;
export type OsrsSocketName = (typeof OSRS_SOCKET_NAMES)[number];

export interface BoneSocketRig {
  skeleton: Skeleton;
  indices: Record<OsrsSocketName, number>;
  containers: Record<OsrsSocketName, Container3D>;
}

const _bLocal = new Matrix4();
const _bWorld = new Matrix4();
const _bPos = new Vector3();
const _bRot = new Quaternion();
const _bScl = new Vector3();

export function createBoneSocketRig(model: Model3D): BoneSocketRig | null {
  const skeleton = model.skeletons[0];
  if (!skeleton) return null;
  const indices = {} as Record<OsrsSocketName, number>;
  const containers = {} as Record<OsrsSocketName, Container3D>;
  for (let i = 0; i < OSRS_SOCKET_NAMES.length; i++) {
    const name = OSRS_SOCKET_NAMES[i];
    indices[name] = skeleton.indexOf(name);
    containers[name] = new Container3D({ label: `socket_${name}`, parent: model });
  }
  return { skeleton, indices, containers };
}

/**
 * Sync all 6 equipment bone socket containers immediately after `model.player.update(...)`.
 * Zero allocations (~0.0015 ms per rig -> ~0.027 ms total for all 18 Tier-1 players!).
 */
export function syncBoneSockets(rig: BoneSocketRig): void {
  const { skeleton, indices, containers } = rig;
  const parent = skeleton.parent;
  const lp = skeleton.localPosition;
  const lr = skeleton.localRotation;
  const ls = skeleton.localScale;

  for (let s = 0; s < OSRS_SOCKET_NAMES.length; s++) {
    const name = OSRS_SOCKET_NAMES[s];
    const startIdx = indices[name];
    if (startIdx === -1) continue;
    _bWorld.identity();
    for (let i = startIdx; i !== -1; i = parent[i]) {
      _bLocal.compose(
        _bPos.fromArray(lp, i * 3),
        _bRot.fromArray(lr, i * 4),
        _bScl.fromArray(ls, i * 3)
      );
      _bWorld.premultiply(_bLocal);
    }
    _bWorld.decompose(_bPos, _bRot, _bScl);
    const socket = containers[name];
    socket.position.copyFrom(_bPos);
    socket.quaternion.copyFrom(_bRot);
    socket.scale.copyFrom(_bScl);
  }
}

/**
 * Smooth 2-state animation cross-fader for @pixi/3d AnimationPlayer (0.12s players, 0.14s NPCs).
 */
export class ClipCrossFader {
  public current: AnimationState | null = null;
  public currentLabel = '';
  private fadingOut: AnimationState | null = null;
  private fadeProgress = 1;
  private fadeDuration = 0.12;
  private readonly fakeTicker = { deltaMS: 16.667, deltaTime: 1 };

  constructor(private readonly player: AnimationPlayer) {}

  public transitionTo(
    label: string,
    duration = 0.12,
    loop = true,
    forceRestart = false,
    onComplete?: () => void
  ): void {
    const next = this.player.getState(label) ?? this.player.getState('idle');
    if (!next) return;
    if (!forceRestart && next === this.current && loop) return;

    if (this.fadingOut && this.fadingOut !== next) {
      this.fadingOut.stop();
      this.fadingOut.weight = 1;
    }
    this.fadingOut = this.current !== next ? this.current : null;
    this.current = next;
    this.currentLabel = label;
    next.loop = loop;
    next.onComplete = onComplete ?? null;

    if (this.fadingOut && duration > 0) {
      next.weight = 0;
      next.gotoAndPlay(0);
      this.fadeDuration = duration;
      this.fadeProgress = 0;
    } else {
      next.weight = 1;
      next.gotoAndPlay(0);
      this.fadeProgress = 1;
    }
  }

  public stopAll(): void {
    this.current?.stop();
    this.fadingOut?.stop();
    this.current = null;
    this.fadingOut = null;
    this.currentLabel = '';
    this.fadeProgress = 1;
  }

  public update(dtSec: number): void {
    if (this.fadingOut) {
      this.fadeProgress = Math.min(1, this.fadeProgress + dtSec / this.fadeDuration);
      if (this.current) this.current.weight = this.fadeProgress;
      this.fadingOut.weight = 1 - this.fadeProgress;
      if (this.fadeProgress >= 1) {
        this.fadingOut.stop();
        this.fadingOut.weight = 1;
        this.fadingOut = null;
      }
    }
    this.fakeTicker.deltaMS = dtSec * 1000;
    this.fakeTicker.deltaTime = dtSec * 60;
    this.player.update(this.fakeTicker as never);
  }
}
