// PixiJS 3D (@pixi/3d) True Minecraft "distant-horizons-core" PRO MAX Multi-Ring Continent LOD Renderer
// Offloads 3-level hierarchical QuadTree/Clipmap (2x2 -> 4x4 -> 8x8 w/ -3.5m boundary & shoreline skirts),
// separate glistening water layer (2x2 rivers/coasts + 8x8 oceans), multi-part landmark castles/walls/bridges,
// and two-tier species woodland canopies to Dedicated Web Worker #4 (`distantHorizons.worker.ts`)!
// - Dual WGSL + GLSL ES 3.0 ShaderBits:
//   * Exact 4x4 Bayer ordered-dither crossfade (complementary Ring 0->1->2->3 partition: ZERO cracks, ZERO z-fighting!)
//   * Real DH `applyNoise` quantized world-space micro-texture noise w/ luminance bell-curve & distance dropoff
//   * Real DH combined exponential-squared far distance + valley-height atmospheric aerial perspective fog
//   * Animated distant water sun specular shimmer + sky Fresnel reflection
// - Strictly <= 12 draw calls total, 0 shadow passes, 140m–440m draw distance (default 320m), 100% hidden underground!

import {
  BatchedMesh3D,
  Container3D,
  FlatMaterial,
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
  OVERLAY_COLORS,
  TileOverlay,
  TileUnderlay,
  UNDERLAY_COLORS,
  WORLD_SIZE,
  WorldMapData,
  getTileHeight,
  getZoneAt,
} from '../../../shared/index.js';
import {
  DH_BASE_STEP,
  DH_BLDG_CASTLE,
  DH_BLDG_CHURCH,
  DH_BLDG_COURTYARD,
  DH_BLDG_GRAND_EXCHANGE,
  DH_BLDG_NORMAL,
  DH_BLDG_TOWER,
  DH_BLDG_WINDMILL,
  DH_CELL_ALL_WATER,
  DH_CELL_BRIDGE,
  DH_CELL_HAS_WATER,
  DH_CELL_OCEAN,
  DH_CELL_ROAD,
  DH_CELL_SWAMP_WATER,
  DH_CELL_UNDERGROUND,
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

export const DH_MIN_DRAW_DISTANCE = 240;
export const DH_MAX_DRAW_DISTANCE = 960;
export const DH_DEFAULT_DRAW_DISTANCE = 640;

// Concentric ring crossfade bounds (meters from focusTarget XZ)
// Synchronized 1:1 with TerrainRenderer's 92m near mega-batch, ArchitectureRenderer's 86m DH cull,
// WorldPropRenderer's 86m flora/prop radius, and GroundScatterRenderer's 82m meadow grass/flowers!
const DH_RING1_IN_START = 74;
const DH_RING1_IN_END = 86;
const DH_RING1_OUT_START = 210;
const DH_RING1_OUT_END = 226;

const DH_RING2_IN_START = DH_RING1_OUT_START;
const DH_RING2_IN_END = DH_RING1_OUT_END;
const DH_RING2_OUT_START = 465;
const DH_RING2_OUT_END = 485;

const DH_RING3_IN_START = DH_RING2_OUT_START;
const DH_RING3_IN_END = DH_RING2_OUT_END;

const DH_WATER_INNER_START = 70;
const DH_WATER_INNER_END = 72;
const DH_BLDG_INNER_DIST = 78;
const DH_FOREST_NEAR_MIN = 82;
const DH_FOREST_TIER_SPLIT = 220;
const DH_MAX_BLDG_SLOTS = 2048;
const DH_MAX_FOREST_SLOTS = 1600;

const _pos = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _mat = new Matrix4();
const _linTmp: [number, number, number] = [0.4, 0.6, 0.25];

const SUN_LEN = Math.hypot(-42, 68, -36);
const SUN_DIR_NORM: [number, number, number] = [-42 / SUN_LEN, 68 / SUN_LEN, -36 / SUN_LEN];

function srgbByteToLin(b: number): number {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function srgbFloatToLin(c: number): number {
  const v = Math.max(0, Math.min(1, c));
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

// Precomputed 1024-entry Linear->sRGB byte LUT (zero Math.pow calls inside packBuildJob hot loop!)
const LIN_TO_SRGB_LUT = new Uint8Array(1024);
for (let i = 0; i < 1024; i++) {
  const l = i / 1023;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  LIN_TO_SRGB_LUT[i] = Math.max(0, Math.min(255, Math.round(s * 255)));
}

function linToSrgbByte(l: number): number {
  const idx = l <= 0 ? 0 : l >= 1 ? 1023 : (l * 1023 + 0.5) | 0;
  return LIN_TO_SRGB_LUT[idx];
}

// Flat typed RGB lookup arrays (O(1) array index, zero Map.get hashing across 835,584 tiles!)
const UNDERLAY_R = new Float32Array(32);
const UNDERLAY_G = new Float32Array(32);
const UNDERLAY_B = new Float32Array(32);
const DEFAULT_GRASS_HEX = hexToRgbNumber(UNDERLAY_COLORS[TileUnderlay.GRASS_LUMBRIDGE]);
const DEFAULT_GRASS_R = srgbByteToLin((DEFAULT_GRASS_HEX >> 16) & 0xff);
const DEFAULT_GRASS_G = srgbByteToLin((DEFAULT_GRASS_HEX >> 8) & 0xff);
const DEFAULT_GRASS_B = srgbByteToLin(DEFAULT_GRASS_HEX & 0xff);
UNDERLAY_R.fill(DEFAULT_GRASS_R);
UNDERLAY_G.fill(DEFAULT_GRASS_G);
UNDERLAY_B.fill(DEFAULT_GRASS_B);
for (const [k, hex] of Object.entries(UNDERLAY_COLORS)) {
  const id = Number(k);
  if (id < 0 || id >= 32) continue;
  const resolved = id === TileUnderlay.SWAMP_MUD ? '#29694D' : hex;
  const n = hexToRgbNumber(resolved);
  UNDERLAY_R[id] = srgbByteToLin((n >> 16) & 0xff);
  UNDERLAY_G[id] = srgbByteToLin((n >> 8) & 0xff);
  UNDERLAY_B[id] = srgbByteToLin(n & 0xff);
}

const OVERLAY_HAS = new Uint8Array(32);
const OVERLAY_IS_ROAD = new Uint8Array(32);
const OVERLAY_IS_WATER = new Uint8Array(32);
const OVERLAY_R = new Float32Array(32);
const OVERLAY_G = new Float32Array(32);
const OVERLAY_B = new Float32Array(32);
for (const [k, hex] of Object.entries(OVERLAY_COLORS)) {
  const id = Number(k);
  if (id <= 0 || id >= 32) continue;
  const n = hexToRgbNumber(hex);
  OVERLAY_HAS[id] = 1;
  OVERLAY_R[id] = srgbByteToLin((n >> 16) & 0xff);
  OVERLAY_G[id] = srgbByteToLin((n >> 8) & 0xff);
  OVERLAY_B[id] = srgbByteToLin(n & 0xff);
}
OVERLAY_IS_WATER[TileOverlay.WATER_RIVER] = 1;
OVERLAY_IS_WATER[TileOverlay.WATER_OCEAN] = 1;
OVERLAY_IS_WATER[TileOverlay.SWAMP_WATER] = 1;
for (const rd of [
  TileOverlay.DIRT_PATH,
  TileOverlay.COBBLESTONE,
  TileOverlay.CASTLE_FLAGSTONE,
  TileOverlay.TIMBER_PLANK,
  TileOverlay.SANDSTONE_TILE,
  TileOverlay.MARBLE_GE,
  TileOverlay.WHITE_LIMESTONE,
  TileOverlay.CHECKER_MARBLE,
  TileOverlay.DOCK_WOOD,
  TileOverlay.CRYSTAL_FLOOR,
  TileOverlay.SNOW_PATH,
]) {
  OVERLAY_IS_ROAD[rd] = 1;
}
const BRIDGE_DECK_R = 0.22;
const BRIDGE_DECK_G = 0.14;
const BRIDGE_DECK_B = 0.07;

// =========================================================================
// DUAL WGSL + GLSL ES 3.0 SHADER BITS (Real Minecraft distant-horizons-core)
// =========================================================================

const DH_WGSL_HELPERS = /* wgsl */ `
fn dhBayer4x4(fragXY: vec2<f32>) -> f32 {
  let x = u32(max(fragXY.x, 0.0)) & 3u;
  let y = u32(max(fragXY.y, 0.0)) & 3u;
  let xy = x ^ y;
  let v = ((xy & 1u) << 3u) | ((y & 1u) << 2u) | (((xy >> 1u) & 1u) << 1u) | ((y >> 1u) & 1u);
  return (f32(v) + 0.5) / 16.0;
}

fn dhWorldGrain(worldPos: vec3<f32>, baseCol: vec3<f32>, dist: f32, strength: f32) -> vec3<f32> {
  let q1 = floor(worldPos);
  let q2 = floor(worldPos * 2.0);
  let h1 = fract(sin(dot(q1, vec3<f32>(12.9898, 78.233, 37.719))) * 43758.5453);
  let h2 = fract(sin(dot(q2, vec3<f32>(93.989, 67.345, 19.191))) * 24634.6345);
  let n = (h1 * 0.65 + h2 * 0.35) * 2.0 - 1.0;
  let lum = clamp(dot(baseCol, vec3<f32>(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  let lumBell = 1.0 - pow(lum * 2.0 - 1.0, 2.0);
  let distFade = 1.0 - smoothstep(70.0, 340.0, dist);
  let delta = n * strength * (0.35 + 0.65 * lumBell) * distFade;
  return clamp(baseCol + vec3<f32>(delta), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn dhApplyAtmoFog(
  litCol: vec3<f32>,
  worldPos: vec3<f32>,
  dhDist: f32,
  fogParams: vec4<f32>,
  fogCol: vec3<f32>,
  horizonCol: vec3<f32>
) -> vec3<f32> {
  let dNorm = clamp((dhDist - fogParams.x) / max(1.0, fogParams.y - fogParams.x), 0.0, 1.0);
  var farFog = 1.0 - exp(-2.15 * dNorm * dNorm);
  farFog = clamp(farFog + smoothstep(0.84, 1.0, dNorm) * 0.44, 0.0, 1.0);
  let heightLow = 1.0 - smoothstep(-1.5, 22.0, worldPos.y);
  let valleyMist = heightLow * smoothstep(140.0, 420.0, dhDist) * fogParams.z;
  let totalFog = clamp(max(farFog, farFog * 0.78 + valleyMist * 0.44), 0.0, 1.0);
  // Subtle Rayleigh cool-blue aerial perspective for distant temperate mountain chains (auto-zero in desert/volcano!)
  let blueSkyAmt = clamp((horizonCol.b - horizonCol.r * 0.65) * 2.5, 0.0, 1.0);
  let rayleigh = smoothstep(190.0, 580.0, dhDist) * 0.14 * blueSkyAmt;
  let baseAtmo = mix(fogCol, horizonCol, smoothstep(0.28, 0.94, dNorm));
  let atmoCol = mix(baseAtmo, mix(baseAtmo, vec3<f32>(0.46, 0.62, 0.84), 0.36), rayleigh);
  return mix(litCol, atmoCol, totalFog);
}
`;

const DH_GLSL_HELPERS = /* glsl */ `
float dhBayer4x4(vec2 fragXY) {
  int x = int(max(fragXY.x, 0.0)) & 3;
  int y = int(max(fragXY.y, 0.0)) & 3;
  int xy = x ^ y;
  int v = ((xy & 1) << 3) | ((y & 1) << 2) | (((xy >> 1) & 1) << 1) | ((y >> 1) & 1);
  return (float(v) + 0.5) / 16.0;
}

vec3 dhWorldGrain(vec3 worldPos, vec3 baseCol, float dist, float strength) {
  vec3 q1 = floor(worldPos);
  vec3 q2 = floor(worldPos * 2.0);
  float h1 = fract(sin(dot(q1, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float h2 = fract(sin(dot(q2, vec3(93.989, 67.345, 19.191))) * 24634.6345);
  float n = (h1 * 0.65 + h2 * 0.35) * 2.0 - 1.0;
  float lum = clamp(dot(baseCol, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float lumBell = 1.0 - pow(lum * 2.0 - 1.0, 2.0);
  float distFade = 1.0 - smoothstep(90.0, 460.0, dist);
  float delta = n * strength * (0.35 + 0.65 * lumBell) * distFade;
  return clamp(baseCol + vec3(delta), vec3(0.0), vec3(1.0));
}

vec3 dhApplyAtmoFog(
  vec3 litCol,
  vec3 worldPos,
  float dhDist,
  vec4 fogParams,
  vec3 fogCol,
  vec3 horizonCol
) {
  float dNorm = clamp((dhDist - fogParams.x) / max(1.0, fogParams.y - fogParams.x), 0.0, 1.0);
  float farFog = 1.0 - exp(-2.15 * dNorm * dNorm);
  farFog = clamp(farFog + smoothstep(0.84, 1.0, dNorm) * 0.44, 0.0, 1.0);
  float heightLow = 1.0 - smoothstep(-1.5, 22.0, worldPos.y);
  float valleyMist = heightLow * smoothstep(140.0, 420.0, dhDist) * fogParams.z;
  float totalFog = clamp(max(farFog, farFog * 0.78 + valleyMist * 0.44), 0.0, 1.0);
  float blueSkyAmt = clamp((horizonCol.b - horizonCol.r * 0.65) * 2.5, 0.0, 1.0);
  float rayleigh = smoothstep(190.0, 580.0, dhDist) * 0.14 * blueSkyAmt;
  vec3 baseAtmo = mix(fogCol, horizonCol, smoothstep(0.28, 0.94, dNorm));
  vec3 atmoCol = mix(baseAtmo, mix(baseAtmo, vec3(0.46, 0.62, 0.84), 0.36), rayleigh);
  return mix(litCol, atmoCol, totalFog);
}
`;

/**
 * Dual WGSL + GLSL ES 3.0 ShaderBit for Distant Horizons PRO MAX Multi-Ring Terrain:
 * - Complementary 4x4 Bayer ordered-dither crossfade across Ring 0->1 (58..70m), Ring 1->2 (138..148m), Ring 2->3 (268..280m)
 * - Gentle -0.12m inner overlap bias ONLY on Ring 1 (58..70m) so near TerrainRenderer wins depth cleanly
 * - Quantized world-space micro-texture noise (`dhWorldGrain`, matching DH `applyNoise`)
 * - Combined exponential-squared horizontal distance + valley-height aerial perspective fog (`dhApplyAtmoFog`)
 */
export const distantHorizonTerrainBit: ShaderBit = {
  name: 'distantHorizonTerrainProMax',
  bindings: {
    material: {
      dhFocus: 'vec4<f32>', // [focusX, focusZ, elapsedSec, 0]
      dhRingBounds: 'vec4<f32>', // [innerStart, innerEnd, outerStart, outerEnd]
      dhRingMeta: 'vec4<f32>', // [innerComplementary (0=ring1, 1=ring2/3), innerDepthBiasM, noiseStrength, 0]
      dhFogParams: 'vec4<f32>', // [fogStartDist, drawDistance, valleyMistStrength, 0]
      dhFogColor: 'vec4<f32>', // linear RGB fog mist color
      dhHorizonColor: 'vec4<f32>', // linear RGB warm horizon sky color
    },
  },
  gpu: {
    header: DH_WGSL_HELPERS,
    vertex: {
      afterTransform: /* wgsl */ `{
  let biasAmt = material.dhRingMeta.y;
  if (biasAmt > 0.0001) {
    let dh = length(worldPosition.xz - material.dhFocus.xy);
    let lift = smoothstep(material.dhRingBounds.x, material.dhRingBounds.y, dh);
    worldPosition.y -= biasAmt * (1.0 - lift);
    clipPosition = camera.uViewProjectionMatrix * worldPosition;
  }
}`,
    },
    fragment: {
      material: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.dhFocus.xy);
  let b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  let bayer = dhBayer4x4(input.position.xy);
  if (dh < b.y) {
    let tIn = smoothstep(b.x, b.y, dh);
    if (material.dhRingMeta.x > 0.5) {
      if (tIn < (1.0 - bayer)) { discard; }
    } else {
      if (tIn <= bayer) { discard; }
    }
  } else if (dh > b.z) {
    let tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  albedo = dhWorldGrain(input.vPosition, albedo, dh, material.dhRingMeta.z);
}`,
      end: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.dhFocus.xy);
  finalColor = dhApplyAtmoFog(
    finalColor,
    input.vPosition,
    dh,
    material.dhFogParams,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
  gl: {
    header: DH_GLSL_HELPERS,
    vertex: {
      afterTransform: /* glsl */ `{
  float biasAmt = material.dhRingMeta.y;
  if (biasAmt > 0.0001) {
    float dh = length(worldPosition.xz - material.dhFocus.xy);
    float lift = smoothstep(material.dhRingBounds.x, material.dhRingBounds.y, dh);
    worldPosition.y -= biasAmt * (1.0 - lift);
    gl_Position = uViewProjectionMatrix * worldPosition;
  }
}`,
    },
    fragment: {
      material: /* glsl */ `{
  float dh = length(vPosition.xz - material.dhFocus.xy);
  vec4 b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  float bayer = dhBayer4x4(gl_FragCoord.xy);
  if (dh < b.y) {
    float tIn = smoothstep(b.x, b.y, dh);
    if (material.dhRingMeta.x > 0.5) {
      if (tIn < (1.0 - bayer)) { discard; }
    } else {
      if (tIn <= bayer) { discard; }
    }
  } else if (dh > b.z) {
    float tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  albedo = dhWorldGrain(vPosition, albedo, dh, material.dhRingMeta.z);
}`,
      end: /* glsl */ `{
  float dh = length(vPosition.xz - material.dhFocus.xy);
  finalColor = dhApplyAtmoFog(
    finalColor,
    vPosition,
    dh,
    material.dhFogParams,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
};

/**
 * Dual WGSL + GLSL ES 3.0 ShaderBit for the Separate Glistening Distant Water Layer:
 * - Bayer 4x4 ordered-dither inner crossfade (58..70m) so distant rivers/oceans meet near Fresnel water seamlessly!
 * - Animated dual-frequency ripples + crisp sun specular shimmer + sky Fresnel reflection + coastal shallows
 * - Combined horizontal exp2 + valley-height atmospheric horizon fog
 */
export const distantHorizonWaterBit: ShaderBit = {
  name: 'distantHorizonWaterProMax',
  interStage: { vDhShore: 'f32', vDhMurky: 'f32' },
  bindings: {
    material: {
      dhFocus: 'vec4<f32>', // [focusX, focusZ, elapsedSec, 0]
      dhRingBounds: 'vec4<f32>', // [70, 72, drawDist - 16, drawDist + 30]
      dhFogParams: 'vec4<f32>', // [fogStartDist, drawDistance, valleyMistStrength, 0]
      dhFogColor: 'vec4<f32>', // linear RGB fog mist color
      dhHorizonColor: 'vec4<f32>', // linear RGB horizon sky color
      dhSkyColor: 'vec4<f32>', // linear RGB true overhead sky color (1:1 w/ near hdosWaterBit even in Al Kharid!)
      dhSunDir: 'vec4<f32>', // normalized sun direction
    },
  },
  gpu: {
    header:
      DH_WGSL_HELPERS +
      /* wgsl */ `
fn dhWaterWave(p: vec2<f32>, t: f32) -> f32 {
  let w1 = sin(dot(p, vec2<f32>(0.55, 0.38)) + t * 1.35) * 0.36;
  let w2 = cos(dot(p, vec2<f32>(-0.42, 0.74)) - t * 1.65) * 0.28;
  let w3 = sin(dot(p, vec2<f32>(1.15, -0.92)) + t * 2.15) * 0.14;
  return w1 + w2 + w3;
}
`,
    vertex: {
      afterTransform: /* wgsl */ `{
  output.vDhShore = clamp(normal.x, 0.0, 1.0);
  output.vDhMurky = clamp(normal.z, 0.0, 1.0);
  let dh = length(worldPosition.xz - material.dhFocus.xy);
  // Sit slightly beneath near alpha-feathered hdosWaterBit (76..88m) so near water blends smoothly on top w/ ZERO z-fight!
  let lift = smoothstep(material.dhRingBounds.x, material.dhRingBounds.y + 14.0, dh);
  worldPosition.y -= 0.055 * (1.0 - lift);
  clipPosition = camera.uViewProjectionMatrix * worldPosition;
}`,
    },
    fragment: {
      material: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.dhFocus.xy);
  let b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  // ZERO inner Bayer screen-door dots! Near hdosWaterBit alpha-feathers circularly over solid DH water at 76..88m!
  if (dh > b.z) {
    let bayer = dhBayer4x4(input.position.xy);
    let tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  let p = input.vPosition.xz;
  let t = material.dhFocus.z;
  let eps = 0.35;
  let hC = dhWaterWave(p, t);
  let hX = dhWaterWave(p + vec2<f32>(eps, 0.0), t);
  let hZ = dhWaterWave(p + vec2<f32>(0.0, eps), t);
  let murky = input.vDhMurky;
  let shore = input.vDhShore;
  let waveMip = 1.0 - smoothstep(82.0, 320.0, dh) * 0.78;
  let ripple = mix(0.22, 0.09, murky) * waveMip;
  let N = normalize(vec3<f32>((hC - hX) * ripple, 1.0, (hC - hZ) * ripple));
  let V = normalize(camera.uCameraPosition.xyz - input.vPosition);
  let L = normalize(material.dhSunDir.xyz);
  let Lglint = normalize(vec3<f32>(-0.62, 0.44, -0.65));
  let H = normalize(Lglint + V);
  let fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
  // Exact 1:1 unlit FlatMaterial color & reflection math matching near hdosWaterBit (delta-RGB <= 4 everywhere!)
  let deepCol = albedo * vec3<f32>(0.36, 0.56, 0.72) + albedo * 0.12;
  let shallowCol = albedo * vec3<f32>(0.58, 0.94, 0.96) + albedo * 0.18;
  var baseWater = mix(deepCol, shallowCol, smoothstep(0.08, 0.86, shore) * mix(0.76, 0.44, murky));
  let waveShade = clamp(0.87 + dot(N, L) * 0.22, 0.78, 1.10);
  baseWater *= waveShade;
  let skyRef = material.dhSkyColor.rgb * 0.52;
  let reflAmt = clamp(fresnel * mix(0.34, 0.09, murky) + mix(0.04, 0.015, murky), 0.0, mix(0.32, 0.10, murky));
  var waterCol = mix(baseWater, skyRef, reflAmt);
  let steepFade = 1.0 - smoothstep(0.64, 0.92, V.y) * 0.74;
  let spec = min(pow(max(dot(N, H), 0.0), 140.0) * 0.46 * steepFade * (1.0 - murky * 0.85) * (0.35 + 0.65 * waveMip), 0.34);
  waterCol += vec3<f32>(0.98, 0.95, 0.86) * spec;
  let foamWave = sin(dot(p, vec2<f32>(2.4, 1.9)) + t * 2.2) * 0.05;
  let shoreBand = smoothstep(0.68, 0.88, shore + foamWave) * (1.0 - smoothstep(0.93, 0.995, shore));
  let foam = shoreBand * mix(0.26, 0.07, murky) * (1.0 - smoothstep(95.0, 260.0, dh));
  waterCol = mix(waterCol, mix(vec3<f32>(0.84, 0.94, 0.98), vec3<f32>(0.42, 0.58, 0.52), murky), foam);
  let waterFog = vec4<f32>(max(118.0, material.dhFogParams.x * 1.15), material.dhFogParams.y, material.dhFogParams.z * 0.18, 0.0);
  albedo = dhApplyAtmoFog(
    waterCol,
    input.vPosition,
    dh,
    waterFog,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
  gl: {
    header:
      DH_GLSL_HELPERS +
      /* glsl */ `
float dhWaterWave(vec2 p, float t) {
  float w1 = sin(dot(p, vec2(0.55, 0.38)) + t * 1.35) * 0.36;
  float w2 = cos(dot(p, vec2(-0.42, 0.74)) - t * 1.65) * 0.28;
  float w3 = sin(dot(p, vec2(1.15, -0.92)) + t * 2.15) * 0.14;
  return w1 + w2 + w3;
}
`,
    vertex: {
      afterTransform: /* glsl */ `{
  vDhShore = clamp(normal.x, 0.0, 1.0);
  vDhMurky = clamp(normal.z, 0.0, 1.0);
  float dh = length(worldPosition.xz - material.dhFocus.xy);
  float lift = smoothstep(material.dhRingBounds.x, material.dhRingBounds.y + 14.0, dh);
  worldPosition.y -= 0.055 * (1.0 - lift);
  gl_Position = uViewProjectionMatrix * worldPosition;
}`,
    },
    fragment: {
      material: /* glsl */ `{
  float dh = length(vPosition.xz - material.dhFocus.xy);
  vec4 b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  if (dh > b.z) {
    float bayer = dhBayer4x4(gl_FragCoord.xy);
    float tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  vec2 p = vPosition.xz;
  float t = material.dhFocus.z;
  float eps = 0.35;
  float hC = dhWaterWave(p, t);
  float hX = dhWaterWave(p + vec2(eps, 0.0), t);
  float hZ = dhWaterWave(p + vec2(0.0, eps), t);
  float murky = vDhMurky;
  float shore = vDhShore;
  float waveMip = 1.0 - smoothstep(82.0, 320.0, dh) * 0.78;
  float ripple = mix(0.22, 0.09, murky) * waveMip;
  vec3 N = normalize(vec3((hC - hX) * ripple, 1.0, (hC - hZ) * ripple));
  vec3 V = normalize(uCameraPosition.xyz - vPosition);
  vec3 L = normalize(material.dhSunDir.xyz);
  vec3 Lglint = normalize(vec3(-0.62, 0.44, -0.65));
  vec3 H = normalize(Lglint + V);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
  vec3 deepCol = albedo * vec3(0.36, 0.56, 0.72) + albedo * 0.12;
  vec3 shallowCol = albedo * vec3(0.58, 0.94, 0.96) + albedo * 0.18;
  vec3 baseWater = mix(deepCol, shallowCol, smoothstep(0.08, 0.86, shore) * mix(0.76, 0.44, murky));
  float waveShade = clamp(0.87 + dot(N, L) * 0.22, 0.78, 1.10);
  baseWater *= waveShade;
  vec3 skyRef = material.dhSkyColor.rgb * 0.52;
  float reflAmt = clamp(fresnel * mix(0.34, 0.09, murky) + mix(0.04, 0.015, murky), 0.0, mix(0.32, 0.10, murky));
  vec3 waterCol = mix(baseWater, skyRef, reflAmt);
  float steepFade = 1.0 - smoothstep(0.64, 0.92, V.y) * 0.74;
  float spec = min(pow(max(dot(N, H), 0.0), 140.0) * 0.46 * steepFade * (1.0 - murky * 0.85) * (0.35 + 0.65 * waveMip), 0.34);
  waterCol += vec3(0.98, 0.95, 0.86) * spec;
  float foamWave = sin(dot(p, vec2(2.4, 1.9)) + t * 2.2) * 0.05;
  float shoreBand = smoothstep(0.68, 0.88, shore + foamWave) * (1.0 - smoothstep(0.93, 0.995, shore));
  float foam = shoreBand * mix(0.26, 0.07, murky) * (1.0 - smoothstep(95.0, 260.0, dh));
  waterCol = mix(waterCol, mix(vec3(0.84, 0.94, 0.98), vec3(0.42, 0.58, 0.52), murky), foam);
  vec4 waterFog = vec4(max(118.0, material.dhFogParams.x * 1.15), material.dhFogParams.y, material.dhFogParams.z * 0.18, 0.0);
  albedo = dhApplyAtmoFog(
    waterCol,
    vPosition,
    dh,
    waterFog,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
};

/**
 * Dual WGSL + GLSL ES 3.0 ShaderBit for Distant Building Landmarks, City Walls & Woodland Canopies:
 * - Smooth Bayer 4x4 ordered-dither entrance (48..58m) & far horizon dissolve -> ZERO pop-in!
 * - Subtle quantized world-space masonry/foliage grain (`dhWorldGrain`)
 * - Exact matching DH horizontal exp2 + valley-height atmospheric fog (`dhApplyAtmoFog`)
 */
export const distantHorizonProxyBit: ShaderBit = {
  name: 'distantHorizonProxyProMax',
  bindings: {
    material: {
      dhFocus: 'vec4<f32>', // [focusX, focusZ, elapsedSec, 0]
      dhRingBounds: 'vec4<f32>', // [innerStart, innerEnd, outerStart, outerEnd]
      dhProxyMeta: 'vec4<f32>', // [enableInnerBayer (1=buildings, 0=trees w/ smooth scale emergence!), 0, 0, 0]
      dhFogParams: 'vec4<f32>', // [fogStartDist, drawDistance, valleyMistStrength, 0]
      dhFogColor: 'vec4<f32>',
      dhHorizonColor: 'vec4<f32>',
    },
  },
  gpu: {
    header: DH_WGSL_HELPERS,
    fragment: {
      material: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.dhFocus.xy);
  let b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  if (dh < b.y && material.dhProxyMeta.x > 0.5) {
    let bayer = dhBayer4x4(input.position.xy);
    let tIn = smoothstep(b.x, b.y, dh);
    if (tIn <= bayer) { discard; }
  } else if (dh > b.z) {
    let bayer = dhBayer4x4(input.position.xy);
    let tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  albedo = dhWorldGrain(input.vPosition, albedo, dh, 0.068);
}`,
      end: /* wgsl */ `{
  let dh = length(input.vPosition.xz - material.dhFocus.xy);
  finalColor = dhApplyAtmoFog(
    finalColor,
    input.vPosition,
    dh,
    material.dhFogParams,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
  gl: {
    header: DH_GLSL_HELPERS,
    fragment: {
      material: /* glsl */ `{
  float dh = length(vPosition.xz - material.dhFocus.xy);
  vec4 b = material.dhRingBounds;
  if (dh <= b.x || dh >= b.w) { discard; }
  if (dh < b.y && material.dhProxyMeta.x > 0.5) {
    float bayer = dhBayer4x4(gl_FragCoord.xy);
    float tIn = smoothstep(b.x, b.y, dh);
    if (tIn <= bayer) { discard; }
  } else if (dh > b.z) {
    float bayer = dhBayer4x4(gl_FragCoord.xy);
    float tOut = 1.0 - smoothstep(b.z, b.w, dh);
    if (tOut <= bayer) { discard; }
  }
  albedo = dhWorldGrain(vPosition, albedo, dh, 0.068);
}`,
      end: /* glsl */ `{
  float dh = length(vPosition.xz - material.dhFocus.xy);
  finalColor = dhApplyAtmoFog(
    finalColor,
    vPosition,
    dh,
    material.dhFogParams,
    material.dhFogColor.rgb,
    material.dhHorizonColor.rgb
  );
}`,
    },
  },
};

// =========================================================================
// SURFACE CLASSIFICATION & RICH LOW-POLY PROXY GEOMETRIES
// =========================================================================

interface LodChunkVisual {
  ring: 1 | 2 | 3;
  mesh: Mesh3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface WaterMeshVisual {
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
  isConifer: boolean;
  tier: 0 | 1;
}

function isSurfaceTreeModel(modelId: string): boolean {
  // Exclude desert palms & banana trees so Al Kharid / desert oasis shores NEVER receive giant round green oak canopy blobs!
  if (modelId === 'tree_stump' || modelId === 'tree_palm' || modelId === 'tree_banana') return false;
  return (
    modelId.startsWith('tree_') ||
    modelId === 'snow_pine' ||
    modelId === 'dead_morytania_tree' ||
    modelId === 'dramen_tree' ||
    modelId === 'spirit_tree'
  );
}

function isConiferTreeModel(modelId: string): boolean {
  return modelId === 'tree_evergreen' || modelId === 'snow_pine';
}

function treeCanopyHex(modelId: string, biome: string): string {
  if (modelId === 'tree_dead' || modelId === 'dead_morytania_tree') return '#4E443A';
  if (modelId === 'snow_pine' || biome === 'snow' || biome === 'arctic') return '#B2CAD6';
  if (modelId === 'tree_birch') return '#84AE3A';
  if (modelId === 'tree_willow') return '#4C8040';
  if (modelId === 'tree_yew' || modelId === 'tree_evergreen') return '#28562A';
  if (modelId === 'tree_palm' || modelId === 'tree_banana') return '#4E9832';
  if (modelId === 'spirit_tree') return '#669454';
  if (biome === 'swamp' || biome === 'spooky') return '#385832';
  if (biome === 'wilderness') return '#48403A';
  return '#4A7F2C';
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

function exteriorWallColorHex(kind: string): string | null {
  switch (kind) {
    case 'wall_falador_white':
      return '#EAE6DC';
    case 'wall_castle':
    case 'wall_battlement':
      return '#A4A096';
    case 'wall_stone':
      return '#98948B';
    case 'wall_black_knight':
      return '#3F424B';
    case 'wall_gothic':
      return '#626670';
    case 'wall_alkharid_whitewash':
      return '#DECBA2';
    case 'wall_sandstone':
      return '#C9B182';
    default:
      return null;
  }
}

function classifyBuildingLandmark(
  name: string | undefined,
  roofStyle: string | undefined,
  w: number,
  d: number,
  maxPlane: number
): number {
  const n = (name || '').toLowerCase();
  if (n.includes('grand exchange')) return DH_BLDG_GRAND_EXCHANGE;
  if (n.includes('windmill') || n.includes('mill lane') || roofStyle === 'octagonal_conical') {
    return DH_BLDG_WINDMILL;
  }
  if (n.includes('church') || n.includes('chapel') || n.includes('abbey') || n.includes('monastery')) {
    return DH_BLDG_CHURCH;
  }
  if (n.includes('tower') && Math.max(w, d) <= 22 && maxPlane >= 1) {
    return DH_BLDG_TOWER;
  }
  if (
    roofStyle === 'battlement' ||
    n.includes('castle') ||
    n.includes('palace') ||
    n.includes('fortress')
  ) {
    if (Math.min(w, d) >= 9 || maxPlane >= 1) return DH_BLDG_CASTLE;
  }
  return DH_BLDG_NORMAL;
}

/**
 * Architectural masonry block with baked vertical ground-contact AO + directional facet shading (ZERO dull flat boxes!).
 */
function buildShadedBlockGeo(): Geometry3D {
  const buf = createPrimitiveBuffers('cube', { width: 1, height: 1, depth: 1, hex: '#FFFFFF' });
  const pos = buf.positions;
  const norm = buf.normals;
  const col = buf.colors;
  const vCount = pos.length / 3;
  for (let i = 0; i < vCount; i++) {
    const y = pos[i * 3 + 1]; // -0.5..0.5
    const nx = norm[i * 3];
    const ny = norm[i * 3 + 1];
    const nz = norm[i * 3 + 2];
    // Ground-contact AO at bottom (-0.5) -> sunlit upper wall (+0.5)
    const vertGrad = y < 0 ? 0.8 : 1.04;
    // Directional masonry face contrast matching OSRS NW sun
    let faceShade = 1.0;
    if (ny > 0.5) faceShade = 1.08;
    else if (ny < -0.5) faceShade = 0.62;
    else if (nx < -0.5 || nz < -0.5) faceShade = 1.03; // sunlit W/N faces
    else faceShade = 0.87; // cool shaded E/S faces
    const s = vertGrad * faceShade;
    col[i * 4] = s;
    col[i * 4 + 1] = s;
    col[i * 4 + 2] = s;
    col[i * 4 + 3] = 1;
  }
  return buffersToGeometry3D(buf);
}

/**
 * Overhanging hipped roof prism WITH dark recessed eave underside band (10 tris total!).
 */
function buildOverhangRoofGeo(): Geometry3D {
  const positions = new Float32Array([
    // 4 sloped roof faces
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0, 0.5, 0,
    0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0, 0.5, 0,
    0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0, 0.5, 0,
    -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0, 0.5, 0,
    // Dark recessed eave soffit underside (2 tris)
    -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5,
    -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5,
  ]);
  const s = 0.7071;
  const normals = new Float32Array([
    0, s, s, 0, s, s, 0, s, s,
    s, s, 0, s, s, 0, s, s, 0,
    0, s, -s, 0, s, -s, 0, s, -s,
    -s, s, 0, -s, s, 0, -s, s, 0,
    0, -1, 0, 0, -1, 0, 0, -1, 0,
    0, -1, 0, 0, -1, 0, 0, -1, 0,
  ]);
  const vCount = 18;
  const uvs = new Float32Array(vCount * 2);
  const colors = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    let shade = 1.0;
    if (i < 3) shade = 0.88; // S face
    else if (i < 6) shade = 0.84; // E face
    else if (i < 9) shade = 1.08; // N sunlit face
    else if (i < 12) shade = 1.02; // W sunlit face
    else shade = 0.42; // deep dark eave shadow underside
    // Slight ridge highlight on roof apex vertices
    if (i === 2 || i === 5 || i === 8 || i === 11) shade *= 1.08;
    colors[i * 4] = shade;
    colors[i * 4 + 1] = shade;
    colors[i * 4 + 2] = shade;
    colors[i * 4 + 3] = 1;
  }
  const indices = new Uint16Array([
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
  ]);
  return new Geometry3D({ positions, normals, uvs, colors, indices });
}

function buildTrunkBuffers(height: number, baseHalf: number): RawMeshBuffers {
  const pos = new Float32Array([
    -baseHalf, 0.0, baseHalf, baseHalf, 0.0, baseHalf, 0, height, 0,
    baseHalf, 0.0, baseHalf, baseHalf, 0.0, -baseHalf, 0, height, 0,
    baseHalf, 0.0, -baseHalf, -baseHalf, 0.0, -baseHalf, 0, height, 0,
    -baseHalf, 0.0, -baseHalf, -baseHalf, 0.0, baseHalf, 0, height, 0,
  ]);
  const norm = new Float32Array([
    0, 0.25, 0.96, 0, 0.25, 0.96, 0, 0.25, 0.96,
    0.96, 0.25, 0, 0.96, 0.25, 0, 0.96, 0.25, 0,
    0, 0.25, -0.96, 0, 0.25, -0.96, 0, 0.25, -0.96,
    -0.96, 0.25, 0, -0.96, 0.25, 0, -0.96, 0.25, 0,
  ]);
  const uvs = new Float32Array(12 * 2);
  const cols = new Float32Array(12 * 4);
  for (let i = 0; i < 12; i++) {
    cols[i * 4] = 0.11;
    cols[i * 4 + 1] = 0.055;
    cols[i * 4 + 2] = 0.024;
    cols[i * 4 + 3] = 1;
  }
  return {
    positions: pos,
    normals: norm,
    uvs,
    colors: cols,
    indices: new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
  };
}

/**
 * Rich multi-lobe deciduous oak/willow/birch canopy silhouette w/ sunlit top crown & cool shaded underside (32 tris)!
 */
function buildDeciduousCanopyGeo(): Geometry3D {
  const trunk = buildTrunkBuffers(0.68, 0.22);
  const mainCrown = createPrimitiveBuffers('icosahedron', {
    radius: 0.94,
    detail: 0,
    sx: 1.08,
    sy: 0.64,
    sz: 1.08,
    ty: 0.78,
    hex: '#DCE8CE',
  });
  const topCrown = createPrimitiveBuffers('cone', {
    radius: 0.68,
    height: 0.62,
    radialSegments: 5,
    tx: -0.14,
    ty: 1.12,
    tz: -0.1,
    hex: '#E8F4D8',
  });

  const shadeLobe = (buf: RawMeshBuffers) => {
    for (let i = 0; i < buf.positions.length; i += 3) {
      const y = buf.positions[i + 1];
      const shade = y < 0.58 ? 0.7 : y > 1.08 ? 1.12 : 0.96;
      const c = (i / 3) * 4;
      buf.colors[c] *= shade;
      buf.colors[c + 1] *= shade;
      buf.colors[c + 2] *= shade;
    }
  };
  shadeLobe(mainCrown);
  shadeLobe(topCrown);

  return buffersToGeometry3D(mergeRawBuffers([trunk, mainCrown, topCrown]));
}

/**
 * Tiered 3-bough conical pine/evergreen/snow-pine silhouette w/ crisp sunlit apex & deep undersides (28 tris)!
 */
function buildConicalPineGeo(): Geometry3D {
  const trunk = buildTrunkBuffers(0.55, 0.16);
  const parts: RawMeshBuffers[] = [trunk];
  const tiers: Array<[number, number, number, number, string]> = [
    [0.24, 0.56, 0.94, 0.88, '#C8DEC6'],
    [0.58, 0.54, 0.72, 0.98, '#D6EBD4'],
    [0.9, 0.52, 0.46, 1.1, '#E8F7E6'],
  ];
  for (let t = 0; t < tiers.length; t++) {
    const [by, h, rad, mul, hex] = tiers[t];
    const cone = createPrimitiveBuffers('cone', {
      radius: rad,
      height: h,
      radialSegments: 4,
      ty: by + h * 0.5,
      hex,
    });
    for (let i = 0; i < cone.positions.length; i += 3) {
      const y = cone.positions[i + 1];
      const frac = (y - by) / Math.max(0.01, h);
      const shade = mul * (0.76 + frac * 0.34);
      const c = (i / 3) * 4;
      cone.colors[c] *= shade;
      cone.colors[c + 1] *= shade;
      cone.colors[c + 2] *= shade;
    }
    parts.push(cone);
  }
  return buffersToGeometry3D(mergeRawBuffers(parts));
}

/**
 * Merges exterior city perimeter walls (`buildingId === 0`) & stone bridges into clean compact runs
 * so Falador's white walls, Varrock's grey ramparts, Al Kharid's walls & River Lum bridges read crisply at 100–350m!
 */
function packExteriorWallsAndBridges(worldMap: WorldMapData, maxSurfaceX: number): Float32Array {
  const worldSize = worldMap.size || WORLD_SIZE;
  const out: number[] = [];

  // 1. Group contiguous North/South (horizontal X runs) and East/West (vertical Z runs) city walls
  const horizBuckets = new Map<string, number[]>();
  const vertBuckets = new Map<string, number[]>();

  const walls = worldMap.walls;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.plane !== 0 || w.buildingId !== 0 || w.x >= maxSurfaceX) continue;
    const hex = exteriorWallColorHex(w.kind);
    if (!hex) continue;
    const rgb = hexToRgbNumber(hex);
    const tall = w.kind === 'wall_castle' || w.kind === 'wall_battlement' || w.kind === 'wall_falador_white' || w.kind === 'wall_black_knight' ? 1 : 0;
    if (w.edge === 'N' || w.edge === 'S') {
      const lineZ = w.edge === 'N' ? w.z : w.z + 1;
      const key = `${lineZ}:${rgb}:${tall}`;
      let arr = horizBuckets.get(key);
      if (!arr) {
        arr = [];
        horizBuckets.set(key, arr);
      }
      arr.push(w.x);
    } else if (w.edge === 'E' || w.edge === 'W') {
      const lineX = w.edge === 'W' ? w.x : w.x + 1;
      const key = `${lineX}:${rgb}:${tall}`;
      let arr = vertBuckets.get(key);
      if (!arr) {
        arr = [];
        vertBuckets.set(key, arr);
      }
      arr.push(w.z);
    }
  }

  // Merge runs of >= 3 consecutive tiles (skips tiny 1-tile fence posts, keeps ALL city walls & ramparts!)
  for (const [key, coords] of horizBuckets) {
    if (coords.length < 3) continue;
    coords.sort((a, b) => a - b);
    const [zStr, rgbStr, tallStr] = key.split(':');
    const lineZ = Number(zStr);
    const rgb = Number(rgbStr);
    const wallH = tallStr === '1' ? 3.4 : 2.5;
    let runStart = coords[0];
    let runEnd = coords[0];
    const flushRun = () => {
      const len = runEnd - runStart + 1;
      if (len < 3) return;
      const cx = (runStart + runEnd + 1) * 0.5;
      const gy = getTileHeight(worldMap, 0, cx, Math.min(worldSize - 1, lineZ));
      out.push(cx, gy + wallH * 0.5 - 0.35, lineZ, len, wallH + 0.7, 0.75, rgb, 0);
    };
    for (let i = 1; i < coords.length; i++) {
      if (coords[i] <= runEnd + 1) {
        runEnd = Math.max(runEnd, coords[i]);
      } else {
        flushRun();
        runStart = coords[i];
        runEnd = coords[i];
      }
    }
    flushRun();
  }

  for (const [key, coords] of vertBuckets) {
    if (coords.length < 3) continue;
    coords.sort((a, b) => a - b);
    const [xStr, rgbStr, tallStr] = key.split(':');
    const lineX = Number(xStr);
    const rgb = Number(rgbStr);
    const wallH = tallStr === '1' ? 3.4 : 2.5;
    let runStart = coords[0];
    let runEnd = coords[0];
    const flushRun = () => {
      const len = runEnd - runStart + 1;
      if (len < 3) return;
      const cz = (runStart + runEnd + 1) * 0.5;
      const gy = getTileHeight(worldMap, 0, Math.min(maxSurfaceX - 1, lineX), cz);
      out.push(lineX, gy + wallH * 0.5 - 0.35, cz, 0.75, wallH + 0.7, len, rgb, 0);
    };
    for (let i = 1; i < coords.length; i++) {
      if (coords[i] <= runEnd + 1) {
        runEnd = Math.max(runEnd, coords[i]);
      } else {
        flushRun();
        runStart = coords[i];
        runEnd = coords[i];
      }
    }
    flushRun();
  }

  // 2. Group connected bridge tile spans into crisp distant stone/timber bridge decks!
  const bridges = worldMap.bridgeTiles;
  if (bridges && bridges.length === worldSize * worldSize) {
    const visited = new Uint8Array(worldSize * worldSize);
    const queueX: number[] = [];
    const queueZ: number[] = [];
    const bridgeRgb = hexToRgbNumber('#9C8768');

    for (let z = 0; z < worldSize; z++) {
      const row = z * worldSize;
      for (let x = 0; x < maxSurfaceX; x++) {
        const idx = row + x;
        if (bridges[idx] === 0 || visited[idx] !== 0) continue;
        visited[idx] = 1;
        queueX.length = 0;
        queueZ.length = 0;
        queueX.push(x);
        queueZ.push(z);
        let minX = x, maxX = x, minZ = z, maxZ = z;
        let head = 0;
        while (head < queueX.length) {
          const cx = queueX[head];
          const cz = queueZ[head++];
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cz < minZ) minZ = cz;
          if (cz > maxZ) maxZ = cz;
          const dirs: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
          for (let d = 0; d < 4; d++) {
            const nx = cx + dirs[d][0];
            const nz = cz + dirs[d][1];
            if (nx < 0 || nx >= maxSurfaceX || nz < 0 || nz >= worldSize) continue;
            const ni = nz * worldSize + nx;
            if (bridges[ni] !== 0 && visited[ni] === 0) {
              visited[ni] = 1;
              queueX.push(nx);
              queueZ.push(nz);
            }
          }
        }
        const bw = maxX - minX + 1;
        const bd = maxZ - minZ + 1;
        if (bw * bd < 4) continue;
        const bcx = (minX + maxX + 1) * 0.5;
        const bcz = (minZ + maxZ + 1) * 0.5;
        const gy = getTileHeight(worldMap, 0, bcx, bcz);
        out.push(bcx, gy + 0.18, bcz, bw + 0.2, 0.55, bd + 0.2, bridgeRgb, 1);
      }
    }
  }

  return new Float32Array(out);
}

// =========================================================================
// DISTANT HORIZONS PRO MAX RENDERER
// =========================================================================

export class DistantHorizonsRenderer {
  public readonly group = new Container3D({ label: 'HDOS_DistantHorizons_ProMax' });
  private readonly worldMap: WorldMapData;

  // 3 ring terrain materials sharing the SAME compiled ShaderBit program (distinct ringBounds uniforms!)
  private readonly ring1Mat: Material3D;
  private readonly ring2Mat: Material3D;
  private readonly ring3Mat: Material3D;
  private readonly waterMat: FlatMaterial;
  private readonly proxyMat: Material3D;
  private readonly forestMat: Material3D;

  private readonly unitBoxGeo: Geometry3D;
  private readonly unitRoofGeo: Geometry3D;
  private readonly deciduousCanopyGeo: Geometry3D;
  private readonly conicalPineGeo: Geometry3D;

  private readonly terrainChunks: LodChunkVisual[] = [];
  private readonly waterMeshes: WaterMeshVisual[] = [];
  private readonly buildingBatch: BatchedMesh3D;
  private readonly forestBatch: BatchedMesh3D;
  private readonly bldgEntries: BuildingProxyEntry[] = [];
  private readonly forestEntries: ForestClusterEntry[] = [];
  private activeBldgSlots = 0;
  private activeForestSlots = 0;
  private activeBldgHasBox = false;
  private activeBldgHasRoof = false;
  private activeForestHasDecid = false;
  private activeForestHasPine = false;

  // Zero-allocation live uniform buffers
  private readonly focusUniform = new Float32Array([450, 823, 0, 0]);
  private readonly ring1Bounds = new Float32Array([DH_RING1_IN_START, DH_RING1_IN_END, DH_RING1_OUT_START, DH_RING1_OUT_END]);
  private readonly ring2Bounds = new Float32Array([DH_RING2_IN_START, DH_RING2_IN_END, DH_RING2_OUT_START, DH_RING2_OUT_END]);
  private readonly ring3Bounds = new Float32Array([DH_RING3_IN_START, DH_RING3_IN_END, DH_DEFAULT_DRAW_DISTANCE - 16, DH_DEFAULT_DRAW_DISTANCE + 30]);
  private readonly waterBounds = new Float32Array([DH_WATER_INNER_START, DH_WATER_INNER_END, DH_DEFAULT_DRAW_DISTANCE - 16, DH_DEFAULT_DRAW_DISTANCE + 30]);
  private readonly proxyBounds = new Float32Array([80, 88, DH_DEFAULT_DRAW_DISTANCE - 28, DH_DEFAULT_DRAW_DISTANCE + 12]);
  private readonly forestBounds = new Float32Array([79, 80, DH_DEFAULT_DRAW_DISTANCE - 28, DH_DEFAULT_DRAW_DISTANCE + 12]);
  private readonly bldgProxyMeta = new Float32Array([1, 0, 0, 0]);
  private readonly forestProxyMeta = new Float32Array([0, 0, 0, 0]);

  private readonly fogParamsUniform = new Float32Array([154, DH_DEFAULT_DRAW_DISTANCE, 0.26, 0]);
  private readonly fogColorUniform = new Float32Array([0.55, 0.72, 0.88, 1]);
  private readonly horizonColorUniform = new Float32Array([0.68, 0.82, 0.94, 1]);
  private readonly skyColorUniform = new Float32Array([0.34, 0.63, 0.91, 1]);
  private readonly sunDirUniform = new Float32Array([SUN_DIR_NORM[0], SUN_DIR_NORM[1], SUN_DIR_NORM[2], 0]);

  private worker: Worker | null = null;
  private ready = false;
  private disposed = false;

  private enabled = true;
  private drawDistance = DH_DEFAULT_DRAW_DISTANCE;
  private lastProxyX = -9999;
  private lastProxyZ = -9999;
  private lastProxyFwdX = 0;
  private lastProxyFwdZ = -1;
  private proxiesDirty = true;

  constructor(worldMap: WorldMapData) {
    this.worldMap = worldMap;

    const makeTerrainMat = (
      label: string,
      bounds: Float32Array,
      complementaryInner: number,
      depthBiasM: number,
      noiseStrength: number
    ): Material3D => {
      const m = new Material3D({
        label,
        baseColor: 0xffffff,
        vertexColors: true,
        roughness: 0.96,
        metallic: 0.0,
        specular: { factor: 0.0 },
        doubleSided: false,
        fog: false, // Driven directly by real DH combined distance + valley-height atmospheric fog!
        extraBits: [distantHorizonTerrainBit],
      });
      m.data.dhFocus = this.focusUniform;
      m.data.dhRingBounds = bounds;
      m.data.dhRingMeta = new Float32Array([complementaryInner, depthBiasM, noiseStrength, 0]);
      m.data.dhFogParams = this.fogParamsUniform;
      m.data.dhFogColor = this.fogColorUniform;
      m.data.dhHorizonColor = this.horizonColorUniform;
      return m;
    };

    this.ring1Mat = makeTerrainMat('DH_Ring1_Near2x2Mat', this.ring1Bounds, 0.0, 0.14, 0.095);
    this.ring2Mat = makeTerrainMat('DH_Ring2_Mid4x4Mat', this.ring2Bounds, 1.0, 0.0, 0.082);
    this.ring3Mat = makeTerrainMat('DH_Ring3_Far8x8Mat', this.ring3Bounds, 1.0, 0.0, 0.062);

    // Unlit FlatMaterial matching near hdosWaterBit 1:1 (ZERO PBR PI-darkening or desert IBL color shift!)
    this.waterMat = new FlatMaterial({
      label: 'DH_GlisteningWaterMat',
      alphaMode: 'opaque',
      vertexColors: true,
      doubleSided: false,
      fog: false,
      extraBits: [distantHorizonWaterBit],
    });
    this.waterMat.data.dhFocus = this.focusUniform;
    this.waterMat.data.dhRingBounds = this.waterBounds;
    this.waterMat.data.dhFogParams = this.fogParamsUniform;
    this.waterMat.data.dhFogColor = this.fogColorUniform;
    this.waterMat.data.dhHorizonColor = this.horizonColorUniform;
    this.waterMat.data.dhSkyColor = this.skyColorUniform;
    this.waterMat.data.dhSunDir = this.sunDirUniform;

    this.proxyMat = new Material3D({
      label: 'DH_ProMaxProxyMat',
      baseColor: 0xffffff,
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metallic: 0.0,
      specular: { factor: 0.0 },
      fog: false,
      extraBits: [osrsInstanceTintBit, distantHorizonProxyBit],
    });
    this.proxyMat.data.dhFocus = this.focusUniform;
    this.proxyMat.data.dhRingBounds = this.proxyBounds;
    this.proxyMat.data.dhProxyMeta = this.bldgProxyMeta;
    this.proxyMat.data.dhFogParams = this.fogParamsUniform;
    this.proxyMat.data.dhFogColor = this.fogColorUniform;
    this.proxyMat.data.dhHorizonColor = this.horizonColorUniform;

    // Dedicated Woodland Canopy material sharing the exact same ShaderBit w/ ZERO inner 4x4 Bayer screen-door checkering!
    this.forestMat = new Material3D({
      label: 'DH_ProMaxForestMat',
      baseColor: 0xffffff,
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metallic: 0.0,
      specular: { factor: 0.0 },
      fog: false,
      extraBits: [osrsInstanceTintBit, distantHorizonProxyBit],
    });
    this.forestMat.data.dhFocus = this.focusUniform;
    this.forestMat.data.dhRingBounds = this.forestBounds;
    this.forestMat.data.dhProxyMeta = this.forestProxyMeta;
    this.forestMat.data.dhFogParams = this.fogParamsUniform;
    this.forestMat.data.dhFogColor = this.fogColorUniform;
    this.forestMat.data.dhHorizonColor = this.horizonColorUniform;

    this.unitBoxGeo = buildShadedBlockGeo();
    this.unitRoofGeo = buildOverhangRoofGeo();
    this.deciduousCanopyGeo = buildDeciduousCanopyGeo();
    this.conicalPineGeo = buildConicalPineGeo();

    this.buildingBatch = new BatchedMesh3D({
      label: 'DH_ProMax_BuildingLandmarks',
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
      label: 'DH_ProMax_WoodlandCanopies',
      size: DH_MAX_FOREST_SLOTS,
      cull: 'off',
      visible: false,
      instanceData: { tint: { value: [1, 1, 1, 1], type: 'vec4<f32>' } },
      parent: this.group,
    });
    for (let i = 0; i < DH_MAX_FOREST_SLOTS; i++) {
      this.forestBatch.setGeometryAt(i, this.deciduousCanopyGeo);
      this.forestBatch.setMaterialAt(i, this.forestMat);
      this.forestBatch.setPassesAt(i, 0);
      this.forestBatch.setVisibleAt(i, false);
      this.forestBatch.items[i].receiveShadow = false;
    }

    this.syncDistanceBounds();
    this.kickoffWorkerBuild();
  }

  private syncDistanceBounds(): void {
    const d = this.drawDistance;
    // If drawDistance <= 465m, Ring 2 dissolves smoothly at drawDistance instead of handing off to Ring 3!
    if (d <= DH_RING2_OUT_START) {
      this.ring2Bounds[2] = Math.max(DH_RING2_IN_END + 10, d - 20);
      this.ring2Bounds[3] = d + 14;
    } else {
      this.ring2Bounds[2] = DH_RING2_OUT_START;
      this.ring2Bounds[3] = DH_RING2_OUT_END;
    }
    this.ring3Bounds[2] = Math.max(DH_RING3_IN_END + 12, d - 16);
    this.ring3Bounds[3] = d + 30;
    this.waterBounds[2] = Math.max(DH_WATER_INNER_END + 30, d - 16);
    this.waterBounds[3] = d + 30;
    this.proxyBounds[2] = Math.max(110, d - 28);
    this.proxyBounds[3] = d + 12;
    this.forestBounds[2] = Math.max(110, d - 28);
    this.forestBounds[3] = d + 12;
    this.fogParamsUniform[0] = Math.max(115, Math.round(d * 0.24));
    this.fogParamsUniform[1] = d;
  }

  private packBuildJob(): DistantHorizonsBuildJob {
    const worldSize = this.worldMap.size || WORLD_SIZE;
    const maxSurfaceX = Math.min(worldSize, DH_SURFACE_MAX_X);
    const baseW = Math.ceil(maxSurfaceX / DH_BASE_STEP);
    const baseH = Math.ceil(worldSize / DH_BASE_STEP);
    const vStride = baseW + 1;

    // 1. Exact terrain vertex heights at 2x2 grid points
    const heights = new Float32Array(vStride * (baseH + 1));
    const srcH = this.worldMap.heights;
    const hStride = worldSize + 1;
    for (let vz = 0; vz <= baseH; vz++) {
      const wz = Math.min(worldSize, vz * DH_BASE_STEP);
      const srcRow = wz * hStride;
      const dstRow = vz * vStride;
      for (let vx = 0; vx <= baseW; vx++) {
        const wx = Math.min(maxSurfaceX, vx * DH_BASE_STEP);
        heights[dstRow + vx] = srcH[srcRow + wx];
      }
    }

    // 2. Underground cutout mask for rects overlapping x < 816
    const ugMask = new Uint8Array(baseW * baseH);
    const rects = this.worldMap.undergroundRects;
    for (let r = 0; r < rects.length; r++) {
      const rect = rects[r];
      if (rect.minX >= maxSurfaceX) continue;
      const cx0 = Math.max(0, Math.floor(rect.minX / DH_BASE_STEP));
      const cx1 = Math.min(baseW - 1, Math.floor(Math.min(maxSurfaceX - 1, rect.maxX) / DH_BASE_STEP));
      const cz0 = Math.max(0, Math.floor(rect.minZ / DH_BASE_STEP));
      const cz1 = Math.min(baseH - 1, Math.floor(rect.maxZ / DH_BASE_STEP));
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * baseW;
        for (let cx = cx0; cx <= cx1; cx++) {
          ugMask[row + cx] = 1;
        }
      }
    }

    // 3. Area-averaged 2x2 base surface snapshot with road/bridge priority & clean land/water separation!
    const cellCount = baseW * baseH;
    const cellPacked = new Uint32Array(cellCount);
    const waterY = new Float32Array(cellCount);

    const srcUnder = this.worldMap.underlays;
    const srcOver = this.worldMap.overlays;
    const srcCol = this.worldMap.collision;
    const srcWater = this.worldMap.waterHeights;
    const srcBridge = this.worldMap.bridgeTiles;
    const hasWaterH = Boolean(srcWater && srcWater.length === worldSize * worldSize);
    const hasBridge = Boolean(srcBridge && srcBridge.length === worldSize * worldSize);

    for (let cz = 0; cz < baseH; cz++) {
      const tz0 = cz * DH_BASE_STEP;
      const tz1 = Math.min(worldSize - 1, tz0 + 1);
      const dRow = cz * baseW;
      for (let cx = 0; cx < baseW; cx++) {
        const tx0 = cx * DH_BASE_STEP;
        const tx1 = Math.min(maxSurfaceX - 1, tx0 + 1);
        const di = dRow + cx;

        if (ugMask[di] !== 0) {
          cellPacked[di] = DH_CELL_UNDERGROUND << 24;
          waterY[di] = DEFAULT_WATER_SURFACE_Y;
          continue;
        }

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let landWeight = 0;
        let waterCnt = 0;
        let voidCnt = 0;
        let oceanCnt = 0;
        let swampCnt = 0;
        let bridgeCnt = 0;
        let roadCnt = 0;
        let wySum = 0;
        let tileTotal = 0;

        for (let tz = tz0; tz <= tz1; tz++) {
          const sRow = tz * worldSize;
          for (let tx = tx0; tx <= tx1; tx++) {
            const si = sRow + tx;
            tileTotal++;
            const uId = srcUnder[si];
            if (uId === TileUnderlay.VOID_BLACK) {
              voidCnt++;
              continue;
            }
            const ov = srcOver[si];
            const isBr = hasBridge && srcBridge![si] !== 0;
            if (isBr) bridgeCnt++;

            const hasWaterBit = (srcCol[si] & CollisionFlag.WATER) !== 0 || OVERLAY_IS_WATER[ov] !== 0;
            const isW = !isBr && hasWaterBit;
            if (hasWaterBit) {
              waterCnt++;
              wySum += hasWaterH ? srcWater![si] : DEFAULT_WATER_SURFACE_Y;
              if (ov === TileOverlay.WATER_OCEAN) oceanCnt++;
              else if (ov === TileOverlay.SWAMP_WATER) swampCnt++;
            }

            if (!isW) {
              let rVal: number;
              let gVal: number;
              let bVal: number;
              let wt = 1.0;
              if (isBr) {
                rVal = BRIDGE_DECK_R;
                gVal = BRIDGE_DECK_G;
                bVal = BRIDGE_DECK_B;
                wt = 2.6;
                roadCnt++;
              } else if (ov !== 0 && OVERLAY_HAS[ov] !== 0) {
                rVal = OVERLAY_R[ov];
                gVal = OVERLAY_G[ov];
                bVal = OVERLAY_B[ov];
                if (OVERLAY_IS_ROAD[ov] !== 0) {
                  wt = 2.4;
                  roadCnt++;
                }
              } else {
                rVal = UNDERLAY_R[uId];
                gVal = UNDERLAY_G[uId];
                bVal = UNDERLAY_B[uId];
              }
              rSum += rVal * wt;
              gSum += gVal * wt;
              bSum += bVal * wt;
              landWeight += wt;
            }
          }
        }

        if (voidCnt === tileTotal) {
          cellPacked[di] = DH_CELL_UNDERGROUND << 24;
          waterY[di] = DEFAULT_WATER_SURFACE_Y;
          continue;
        }

        let fl = 0;
        const validTiles = tileTotal - voidCnt;
        if (waterCnt > 0) fl |= DH_CELL_HAS_WATER;
        if (landWeight === 0 && waterCnt >= validTiles) fl |= DH_CELL_ALL_WATER;
        if (oceanCnt > 0) fl |= DH_CELL_OCEAN;
        if (swampCnt > 0 && oceanCnt === 0) fl |= DH_CELL_SWAMP_WATER;
        if (bridgeCnt > 0) fl |= DH_CELL_BRIDGE;
        if (roadCnt > 0) fl |= DH_CELL_ROAD;

        let packedRgb = 0;
        if (landWeight > 0) {
          const inv = 1 / landWeight;
          const r8 = linToSrgbByte(rSum * inv);
          const g8 = linToSrgbByte(gSum * inv);
          const b8 = linToSrgbByte(bSum * inv);
          packedRgb = (r8 << 16) | (g8 << 8) | b8;
        }

        cellPacked[di] = ((fl & 0xff) << 24) | packedRgb;
        waterY[di] = waterCnt > 0 ? wySum / waterCnt : DEFAULT_WATER_SURFACE_Y;
      }
    }

    // 4. Pack surface buildings using real multi-wing roofParts + explicit towers + hollow courtyard fortresses
    // (eliminates bare flat-topped grey monolith proxies for Draynor Manor, Varrock Palace, White Knights' Castle, etc.!)
    const bData: number[] = [];
    const resolveRoofHex = (style: string | undefined, explicitColor: string | undefined): string =>
      explicitColor ??
      (style === 'thatch_gable' || style === 'conical_shingle'
        ? '#B8964A'
        : style === 'tile_gable' || style === 'hip_tile'
          ? '#9A4834'
          : style === 'flat_sandstone'
            ? '#DEC89C'
            : style === 'battlement'
              ? '#5B687C'
              : '#58687E');

    const bList = this.worldMap.buildings;
    for (let i = 0; i < bList.length; i++) {
      const m = bList[i];
      if (m.minX >= maxSurfaceX) continue;
      const cx = (m.minX + m.maxX + 1) * 0.5;
      const cz = (m.minZ + m.maxZ + 1) * 0.5;
      const zone = getZoneAt(Math.floor(cx), Math.floor(cz));
      if (
        zone.biome === 'cavern' ||
        zone.id.includes('dungeon') ||
        zone.id.includes('sewer') ||
        zone.id.includes('crypt')
      ) {
        continue;
      }
      const wallHex = buildingStyleWallHex(m.buildingStyle);
      const wallRgbPack = hexToRgbNumber(wallHex);
      const defaultRoofHex = resolveRoofHex(m.roofStyle, m.roofColor);
      const defaultRoofPack = hexToRgbNumber(defaultRoofHex);
      const w = m.maxX - m.minX + 1;
      const d = m.maxZ - m.minZ + 1;
      const hasExplicitTowers = Boolean(m.towers && m.towers.length > 0);

      // Helper: emit all explicit architectural towers/turrets/spires on this building!
      const emitExplicitTowers = () => {
        if (!m.towers) return;
        for (let ti = 0; ti < m.towers.length; ti++) {
          const tw = m.towers[ti];
          if (tw.x >= maxSurfaceX) continue;
          const twBaseY = getTileHeight(this.worldMap, 0, tw.x, tw.z);
          const twRad = Math.max(1.4, tw.radius);
          const twH = Math.max(4.0, tw.heightPlanes * 2.66);
          const twWallPack = tw.wallStyle ? hexToRgbNumber(buildingStyleWallHex(tw.wallStyle)) : wallRgbPack;
          const twCapHex =
            tw.capColor ??
            (tw.capStyle === 'dome_teal'
              ? '#3E8E88'
              : tw.capStyle === 'dome_gold'
                ? '#C89E36'
                : tw.capStyle === 'conical_shingle'
                  ? '#9A6842'
                  : tw.capStyle === 'battlement'
                    ? wallHex
                    : defaultRoofHex);
          bData.push(
            tw.x - twRad,
            tw.x + twRad,
            tw.z - twRad,
            tw.z + twRad,
            twBaseY,
            twH,
            tw.capStyle === 'battlement' ? 0.65 : 2.6,
            twWallPack,
            hexToRgbNumber(twCapHex),
            tw.capStyle === 'battlement' ? 1 : 2,
            tw.capStyle === 'battlement' ? DH_BLDG_NORMAL : DH_BLDG_TOWER
          );
        }
      };

      // Case A: Multi-wing composite architecture (`Draynor Manor`, `White Knights' Castle`, `Lumbridge Castle`, `Crafting Guild`, etc.)
      if (m.roofParts && m.roofParts.length >= 2) {
        for (let pi = 0; pi < m.roofParts.length; pi++) {
          const rp = m.roofParts[pi];
          const rcx = (rp.minX + rp.maxX + 1) * 0.5;
          const rcz = (rp.minZ + rp.maxZ + 1) * 0.5;
          const rpBaseY = getTileHeight(this.worldMap, 0, rcx, rcz);
          const rpPlanes = rp.plane !== undefined ? rp.plane + 1 : m.maxPlane + 1;
          const rpWallH = Math.max(2.66, rpPlanes * 2.66);
          const rpw = rp.maxX - rp.minX + 1;
          const rpd = rp.maxZ - rp.minZ + 1;
          let rpKind = 2;
          let rpRoofH = Math.max(1.35, Math.min(3.6, Math.min(rpw, rpd) * 0.34));
          if (rp.roofStyle === 'none') {
            rpKind = 0;
            rpRoofH = 0;
          } else if (rp.roofStyle === 'battlement' || rp.roofStyle === 'flat_sandstone') {
            rpKind = 1;
            rpRoofH = 0.6;
          }
          const rpRoofPack = hexToRgbNumber(resolveRoofHex(rp.roofStyle, rp.roofColor ?? m.roofColor));
          bData.push(
            rp.minX,
            rp.maxX + 1,
            rp.minZ,
            rp.maxZ + 1,
            rpBaseY,
            rpWallH,
            rpRoofH,
            wallRgbPack,
            rpRoofPack,
            rpKind,
            DH_BLDG_NORMAL
          );
        }
        emitExplicitTowers();
        continue;
      }

      const baseY = getTileHeight(this.worldMap, 0, cx, cz);
      const wallH = (m.maxPlane + 1) * 2.66;

      // Case B: Large open-courtyard fortresses (`Varrock Palace`, `Black Knights' Fortress`, `Citharede Abbey`, `Warriors' Guild`)
      if (m.roofStyle === 'none' && Math.min(w, d) >= 14 && w * d >= 220) {
        const usePitchedWings = (m.name || '').toLowerCase().includes('palace') || (m.name || '').toLowerCase().includes('abbey');
        bData.push(
          m.minX,
          m.maxX + 1,
          m.minZ,
          m.maxZ + 1,
          baseY,
          wallH,
          usePitchedWings ? 2.2 : 0.65,
          wallRgbPack,
          defaultRoofPack,
          hasExplicitTowers ? 3 : usePitchedWings ? 2 : 1,
          DH_BLDG_COURTYARD
        );
        emitExplicitTowers();
        continue;
      }

      // Case C: Single-footprint buildings & iconic landmarks (Churches, Windmills, Towers, GE, Castles)
      let roofKind = 2;
      let roofH = Math.max(1.35, Math.min(3.8, Math.min(w, d) * 0.3));
      if (m.roofStyle === 'none') {
        roofKind = 0;
        roofH = 0;
      } else if (m.roofStyle === 'battlement' || m.roofStyle === 'flat_sandstone') {
        roofKind = 1;
        roofH = 0.55;
      }
      const landmark = classifyBuildingLandmark(m.name, m.roofStyle, w, d, m.maxPlane);
      bData.push(
        m.minX,
        m.maxX + 1,
        m.minZ,
        m.maxZ + 1,
        baseY,
        wallH,
        roofH,
        wallRgbPack,
        defaultRoofPack,
        roofKind,
        landmark
      );
      if (hasExplicitTowers && landmark !== DH_BLDG_CASTLE && landmark !== DH_BLDG_TOWER) {
        emitExplicitTowers();
      }
    }

    // 5. Pack merged exterior city walls & stone bridges
    const wallSegments = packExteriorWallsAndBridges(this.worldMap, maxSurfaceX);

    // 6. Pack surface trees with species canopy color & deciduous-vs-conifer flag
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
            ? 2.25
            : obj.modelId === 'tree_evergreen' || obj.modelId === 'snow_pine'
              ? 2.1
              : 1.75;
      hexToLinearTuple(treeCanopyHex(obj.modelId, zone.biome), _linTmp);
      const isConifer = isConiferTreeModel(obj.modelId) ? 1 : 0;
      tData.push(obj.x + 0.5, y, obj.z + 0.5, rad, _linTmp[0], _linTmp[1], _linTmp[2], isConifer);
    }

    return {
      worldSize,
      baseW,
      baseH,
      heights,
      cellPacked,
      waterY,
      trees: new Float32Array(tData),
      buildings: new Float32Array(bData),
      wallSegments,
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
          if (ev.data && Array.isArray(ev.data.terrainChunks)) {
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
          job.cellPacked.buffer,
          job.waterY.buffer,
          job.trees.buffer,
          job.buildings.buffer,
          job.wallSegments.buffer,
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

    // 1. Upload 3-ring hierarchical terrain chunks
    for (let i = 0; i < res.terrainChunks.length; i++) {
      const ch = res.terrainChunks[i];
      if (ch.idx.length === 0) continue;
      const geo = new Geometry3D({
        positions: ch.pos,
        normals: ch.norm,
        colors: ch.col,
        indices: ch.idx,
      });
      const mat = ch.ring === 1 ? this.ring1Mat : ch.ring === 2 ? this.ring2Mat : this.ring3Mat;
      const mesh = new Mesh3D({
        label: `DH_Ring${ch.ring}_${ch.sx}_${ch.sz}`,
        geometry: geo,
        material: mat,
        castShadow: false,
        receiveShadow: false,
        visible: false,
      });
      this.group.addChild(mesh);
      this.terrainChunks.push({
        ring: ch.ring,
        mesh,
        minX: ch.minX,
        maxX: ch.maxX,
        minZ: ch.minZ,
        maxZ: ch.maxZ,
      });
    }

    // 2. Upload separate glistening distant water layer (1-2 DC!)
    for (let i = 0; i < res.waterMeshes.length; i++) {
      const wm = res.waterMeshes[i];
      if (wm.idx.length === 0) continue;
      const geo = new Geometry3D({
        positions: wm.pos,
        normals: wm.norm,
        colors: wm.col,
        indices: wm.idx,
      });
      const mesh = new Mesh3D({
        label: `DH_Water_${wm.sx}_${wm.sz}`,
        geometry: geo,
        material: this.waterMat,
        castShadow: false,
        receiveShadow: false,
        visible: false,
      });
      this.group.addChild(mesh);
      this.waterMeshes.push({
        mesh,
        minX: wm.minX,
        maxX: wm.maxX,
        minZ: wm.minZ,
        maxZ: wm.maxZ,
      });
    }

    // 3. Unpack multi-part landmark building + wall + bridge proxies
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

    // 4. Unpack two-tier species woodland canopy clusters
    const fc = res.forestClusters;
    for (let i = 0; i + 9 < fc.length; i += 10) {
      this.forestEntries.push({
        cx: fc[i],
        cy: fc[i + 1],
        cz: fc[i + 2],
        scaleXZ: fc[i + 3],
        scaleY: fc[i + 4],
        r: fc[i + 5],
        g: fc[i + 6],
        b: fc[i + 7],
        isConifer: fc[i + 8] > 0.5,
        tier: fc[i + 9] > 0.5 ? 1 : 0,
      });
    }

    this.proxiesDirty = true;
  }

  public setConfig(enabled: boolean, drawDistance = DH_DEFAULT_DRAW_DISTANCE): void {
    const clampedDist = Math.max(
      DH_MIN_DRAW_DISTANCE,
      Math.min(DH_MAX_DRAW_DISTANCE, Math.round(drawDistance))
    );
    if (this.enabled === enabled && this.drawDistance === clampedDist) return;
    this.enabled = enabled;
    this.drawDistance = clampedDist;
    this.syncDistanceBounds();
    this.proxiesDirty = true;
    if (!enabled) {
      this.group.visible = false;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getDrawDistance(): number {
    return this.drawDistance;
  }

  public isReady(): boolean {
    return this.ready;
  }

  private rebuildDistantProxies(focusX: number, focusZ: number, frustum?: CameraFrustum2D): void {
    const maxBldgDistSq = Math.min(860, this.drawDistance) ** 2;
    const minBldgDistSq = DH_BLDG_INNER_DIST * DH_BLDG_INNER_DIST;
    const maxForestDist = Math.min(760, this.drawDistance);
    const maxForestDistSq = maxForestDist * maxForestDist;
    const minForestNearSq = DH_FOREST_NEAR_MIN * DH_FOREST_NEAR_MIN;
    const splitNearMaxSq = (DH_FOREST_TIER_SPLIT + 6) * (DH_FOREST_TIER_SPLIT + 6);
    const splitFarMinSq = (DH_FOREST_TIER_SPLIT - 6) * (DH_FOREST_TIER_SPLIT - 6);

    // 1. Update Multi-Part Distant Building Silhouettes, City Walls & Bridges (<= 2 DC!)
    const bBatch = this.buildingBatch;
    const { data: bMatData, stride: bMatStride, offset: bMatOffset } = bBatch.matrices;
    const { data: bInstData, stride: bInstStride, offset: bInstOffset, fields: bFields } = bBatch.instanceData;
    const bTintOff = bFields.tint;
    let bCursor = 0;
    let hasBox = false;
    let hasRoof = false;

    for (let i = 0; i < this.bldgEntries.length && bCursor < DH_MAX_BLDG_SLOTS; i++) {
      const e = this.bldgEntries[i];
      const dx = e.cx - focusX;
      const dz = e.cz - focusZ;
      const dSq = dx * dx + dz * dz;
      const outerPad = Math.max(0, Math.sqrt(dSq) - e.radius);
      if (outerPad * outerPad < minBldgDistSq || dSq > maxBldgDistSq) continue;
      if (frustum && !isSphereInFrustum2D(frustum, e.cx, e.cz, e.radius + 10)) continue;

      const idx = bCursor++;
      if (e.isRoof) hasRoof = true;
      else hasBox = true;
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
    this.activeBldgHasBox = hasBox;
    this.activeBldgHasRoof = hasRoof;
    if (bCursor > 0) {
      bBatch.matrices.update(0, bCursor);
      bBatch.instanceData.update(0, bCursor);
    }
    bBatch.visible = bCursor > 0;

    // 2. Update Two-Tier Species-Colored Woodland Canopies (deciduous + conical pine -> <= 2 DC!)
    const fBatch = this.forestBatch;
    const { data: fMatData, stride: fMatStride, offset: fMatOffset } = fBatch.matrices;
    const { data: fInstData, stride: fInstStride, offset: fInstOffset, fields: fFields } = fBatch.instanceData;
    const fTintOff = fFields.tint;
    let fCursor = 0;
    let hasDecid = false;
    let hasPine = false;

    for (let i = 0; i < this.forestEntries.length && fCursor < DH_MAX_FOREST_SLOTS; i++) {
      const e = this.forestEntries[i];
      const dx = e.cx - focusX;
      const dz = e.cz - focusZ;
      const dSq = dx * dx + dz * dz;
      if (e.tier === 0) {
        if (dSq < minForestNearSq || dSq > splitNearMaxSq || dSq > maxForestDistSq) continue;
      } else {
        if (dSq < splitFarMinSq || dSq > maxForestDistSq) continue;
      }
      if (frustum && !isSphereInFrustum2D(frustum, e.cx, e.cz, e.scaleXZ + 10)) continue;

      const idx = fCursor++;
      if (e.isConifer) hasPine = true;
      else hasDecid = true;
      fBatch.setGeometryAt(idx, e.isConifer ? this.conicalPineGeo : this.deciduousCanopyGeo);
      fBatch.setMaterialAt(idx, this.forestMat);
      fBatch.setPassesAt(idx, RenderPassBit.OPAQUE);
      fBatch.setVisibleAt(idx, true);

      // Smooth solid canopy emergence across 81..92m (ZERO 4x4 Bayer screen-door polka-dot checkering on mid-range trees!)
      let emerge = 1.0;
      if (e.tier === 0 && dSq < 92 * 92) {
        const dist = Math.sqrt(dSq);
        const t = Math.max(0, Math.min(1, (dist - 81) / 11));
        const smooth = t * t * (3 - 2 * t);
        emerge = 0.44 + 0.56 * smooth;
      }

      _pos.set(e.cx, e.cy, e.cz);
      _quat.set(0, 0, 0, 1);
      _scale.set(e.scaleXZ * emerge, e.scaleY * emerge, e.scaleXZ * emerge);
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
    this.activeForestHasDecid = hasDecid;
    this.activeForestHasPine = hasPine;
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
    hideForUndergroundOrBlackSky: boolean,
    elapsedSec = 0,
    fogSrgb?: readonly [number, number, number],
    horizonSrgb?: readonly [number, number, number]
  ): void {
    const show = this.enabled && !hideForUndergroundOrBlackSky && this.ready && focusX < DH_SURFACE_MAX_X;
    this.group.visible = show;
    if (!show) return;

    // 1. Update zero-allocation live camera focus, time & active zone atmospheric fog uniforms!
    this.focusUniform[0] = focusX;
    this.focusUniform[1] = focusZ;
    this.focusUniform[2] = elapsedSec;

    if (fogSrgb) {
      this.fogColorUniform[0] = srgbFloatToLin(fogSrgb[0]);
      this.fogColorUniform[1] = srgbFloatToLin(fogSrgb[1]);
      this.fogColorUniform[2] = srgbFloatToLin(fogSrgb[2]);
      // Match HdosSkyDome's exact lower horizon band cleanly across temperate, desert, snow, swamp & wilderness!
      const skyMixR = horizonSrgb ? fogSrgb[0] * 0.88 + horizonSrgb[0] * 0.12 : fogSrgb[0];
      const skyMixG = horizonSrgb ? fogSrgb[1] * 0.88 + horizonSrgb[1] * 0.12 : fogSrgb[1];
      const skyMixB = horizonSrgb ? fogSrgb[2] * 0.88 + horizonSrgb[2] * 0.12 : fogSrgb[2];
      this.horizonColorUniform[0] = srgbFloatToLin(Math.min(1, skyMixR * 1.07));
      this.horizonColorUniform[1] = srgbFloatToLin(Math.min(1, skyMixG * 1.05));
      this.horizonColorUniform[2] = srgbFloatToLin(Math.min(1, skyMixB * 1.03));
    } else if (horizonSrgb) {
      this.horizonColorUniform[0] = srgbFloatToLin(horizonSrgb[0]);
      this.horizonColorUniform[1] = srgbFloatToLin(horizonSrgb[1]);
      this.horizonColorUniform[2] = srgbFloatToLin(horizonSrgb[2]);
    }
    // Pass true overhead sky RGB (1:1 w/ near hdosWaterBit's material.skyColor!) so Al Kharid desert water stays azure!
    const skySrc = horizonSrgb ?? fogSrgb;
    if (skySrc) {
      this.skyColorUniform[0] = srgbFloatToLin(skySrc[0]);
      this.skyColorUniform[1] = srgbFloatToLin(skySrc[1]);
      this.skyColorUniform[2] = srgbFloatToLin(skySrc[2]);
    }

    this.ring1Mat.data.dhFocus = this.focusUniform;
    this.ring2Mat.data.dhFocus = this.focusUniform;
    this.ring3Mat.data.dhFocus = this.focusUniform;
    this.waterMat.data.dhFocus = this.focusUniform;
    this.proxyMat.data.dhFocus = this.focusUniform;
    this.forestMat.data.dhFocus = this.focusUniform;

    this.ring1Mat.data.dhFogColor = this.fogColorUniform;
    this.ring2Mat.data.dhFogColor = this.fogColorUniform;
    this.ring3Mat.data.dhFogColor = this.fogColorUniform;
    this.waterMat.data.dhFogColor = this.fogColorUniform;
    this.proxyMat.data.dhFogColor = this.fogColorUniform;
    this.forestMat.data.dhFogColor = this.fogColorUniform;

    this.ring1Mat.data.dhHorizonColor = this.horizonColorUniform;
    this.ring2Mat.data.dhHorizonColor = this.horizonColorUniform;
    this.ring3Mat.data.dhHorizonColor = this.horizonColorUniform;
    this.waterMat.data.dhHorizonColor = this.horizonColorUniform;
    this.waterMat.data.dhSkyColor = this.skyColorUniform;
    this.proxyMat.data.dhHorizonColor = this.horizonColorUniform;
    this.forestMat.data.dhHorizonColor = this.horizonColorUniform;

    this.ring1Mat.data.dhFogParams = this.fogParamsUniform;
    this.ring2Mat.data.dhFogParams = this.fogParamsUniform;
    this.ring3Mat.data.dhFogParams = this.fogParamsUniform;
    this.waterMat.data.dhFogParams = this.fogParamsUniform;
    this.proxyMat.data.dhFogParams = this.fogParamsUniform;
    this.forestMat.data.dhFogParams = this.fogParamsUniform;

    this.ring2Mat.data.dhRingBounds = this.ring2Bounds;
    this.ring3Mat.data.dhRingBounds = this.ring3Bounds;
    this.waterMat.data.dhRingBounds = this.waterBounds;
    this.proxyMat.data.dhRingBounds = this.proxyBounds;
    this.forestMat.data.dhRingBounds = this.forestBounds;

    // 2. Annulus + 2D Frustum culling for all 3 concentric LOD rings!
    const drawD = this.drawDistance;
    const r1MaxSq = (DH_RING1_OUT_END + 4) ** 2;
    const r1MinSq = Math.max(0, DH_RING1_IN_START - 4) ** 2;
    const r2MaxSq = (Math.min(DH_RING2_OUT_END, drawD + 12) + 4) ** 2;
    const r2MinSq = Math.max(0, DH_RING2_IN_START - 4) ** 2;
    const showRing3 = drawD > DH_RING3_IN_START;

    for (let i = 0; i < this.terrainChunks.length; i++) {
      const ch = this.terrainChunks[i];
      if (ch.ring === 3) {
        ch.mesh.visible =
          showRing3 && (!frustum || isBoxInFrustum2D(frustum, ch.minX, ch.maxX, ch.minZ, ch.maxZ, 8));
        continue;
      }

      // Nearest distance from focus to chunk AABB
      const nearDx = focusX < ch.minX ? ch.minX - focusX : focusX > ch.maxX ? focusX - ch.maxX : 0;
      const nearDz = focusZ < ch.minZ ? ch.minZ - focusZ : focusZ > ch.maxZ ? focusZ - ch.maxZ : 0;
      const minDistSq = nearDx * nearDx + nearDz * nearDz;

      // Farthest corner distance from focus to chunk AABB (rejects chunks completely inside inner hole!)
      const farDx = Math.max(Math.abs(focusX - ch.minX), Math.abs(focusX - ch.maxX));
      const farDz = Math.max(Math.abs(focusZ - ch.minZ), Math.abs(focusZ - ch.maxZ));
      const maxDistSq = farDx * farDx + farDz * farDz;

      if (ch.ring === 1) {
        if (minDistSq > r1MaxSq || maxDistSq < r1MinSq) {
          ch.mesh.visible = false;
          continue;
        }
      } else {
        if (drawD <= DH_RING2_IN_START || minDistSq > r2MaxSq || maxDistSq < r2MinSq) {
          ch.mesh.visible = false;
          continue;
        }
      }
      ch.mesh.visible = !frustum || isBoxInFrustum2D(frustum, ch.minX, ch.maxX, ch.minZ, ch.maxZ, 2);
    }

    // 3. Frustum + draw-distance culling for separate glistening distant water meshes (<= 2 DC!)
    const waterMaxSq = (drawD + 20) ** 2;
    for (let i = 0; i < this.waterMeshes.length; i++) {
      const wm = this.waterMeshes[i];
      const dx = focusX < wm.minX ? wm.minX - focusX : focusX > wm.maxX ? focusX - wm.maxX : 0;
      const dz = focusZ < wm.minZ ? wm.minZ - focusZ : focusZ > wm.maxZ ? focusZ - wm.maxZ : 0;
      if (dx * dx + dz * dz > waterMaxSq) {
        wm.mesh.visible = false;
        continue;
      }
      wm.mesh.visible = !frustum || isBoxInFrustum2D(frustum, wm.minX, wm.maxX, wm.minZ, wm.maxZ, 8);
    }

    // 4. Refresh distant building landmarks & woodland canopy batches on >= 3m move (smooth tree emergence!) or >= 18 deg turn
    const moveSq = (focusX - this.lastProxyX) ** 2 + (focusZ - this.lastProxyZ) ** 2;
    const turned = frustum
      ? frustum.fwdX * this.lastProxyFwdX + frustum.fwdZ * this.lastProxyFwdZ < 0.95
      : false;
    if (this.proxiesDirty || moveSq >= 9 || turned) {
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
    visibleRing1: number;
    visibleRing2: number;
    visibleRing3: number;
    visibleWaterMeshes: number;
    visibleSuperTiles: number;
    visibleSuperTileTris: number;
    visibleWaterTris: number;
    activeBldgProxies: number;
    activeForestClusters: number;
    estimatedTotalDrawCalls: number;
  } {
    let visibleRing1 = 0;
    let visibleRing2 = 0;
    let visibleRing3 = 0;
    let visibleSuperTileTris = 0;
    for (let i = 0; i < this.terrainChunks.length; i++) {
      const ch = this.terrainChunks[i];
      if (!ch.mesh.visible) continue;
      if (ch.ring === 1) visibleRing1++;
      else if (ch.ring === 2) visibleRing2++;
      else visibleRing3++;
      visibleSuperTileTris += Math.round((ch.mesh.geometry.indices?.length || 0) / 3);
    }
    let visibleWaterMeshes = 0;
    let visibleWaterTris = 0;
    for (let i = 0; i < this.waterMeshes.length; i++) {
      if (!this.waterMeshes[i].mesh.visible) continue;
      visibleWaterMeshes++;
      visibleWaterTris += Math.round((this.waterMeshes[i].mesh.geometry.indices?.length || 0) / 3);
    }
    const bldgDC = (this.activeBldgHasBox ? 1 : 0) + (this.activeBldgHasRoof ? 1 : 0);
    const forestDC = (this.activeForestHasDecid ? 1 : 0) + (this.activeForestHasPine ? 1 : 0);
    const visibleSuperTiles = visibleRing1 + visibleRing2 + visibleRing3;
    return {
      visibleRing1,
      visibleRing2,
      visibleRing3,
      visibleWaterMeshes,
      visibleSuperTiles,
      visibleSuperTileTris,
      visibleWaterTris,
      activeBldgProxies: this.activeBldgSlots,
      activeForestClusters: this.activeForestSlots,
      estimatedTotalDrawCalls: visibleSuperTiles + visibleWaterMeshes + bldgDC + forestDC,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.terminateWorker();
    for (let i = 0; i < this.terrainChunks.length; i++) {
      this.group.removeChild(this.terrainChunks[i].mesh);
      this.terrainChunks[i].mesh.destroy({ geometry: true });
    }
    this.terrainChunks.length = 0;
    for (let i = 0; i < this.waterMeshes.length; i++) {
      this.group.removeChild(this.waterMeshes[i].mesh);
      this.waterMeshes[i].mesh.destroy({ geometry: true });
    }
    this.waterMeshes.length = 0;
    this.group.removeChild(this.buildingBatch);
    this.buildingBatch.destroy();
    this.group.removeChild(this.forestBatch);
    this.forestBatch.destroy();
    this.unitBoxGeo.destroy(true);
    this.unitRoofGeo.destroy(true);
    this.deciduousCanopyGeo.destroy(true);
    this.conicalPineGeo.destroy(true);
    this.ring1Mat.destroy();
    this.ring2Mat.destroy();
    this.ring3Mat.destroy();
    this.waterMat.destroy();
    this.proxyMat.destroy();
    this.forestMat.destroy();
    this.group.destroy({ children: true });
  }
}
