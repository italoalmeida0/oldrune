// PixiJS 3D (@pixi/3d) Dual-Backend (WGSL + GLSL ES 3.0) HDOS Sky Dome + Drifting Clouds,
// Procedural HDR rg11b10ufloat Studio Sky IBL CubeTexture, Fresnel Reflective Animated Water,
// 6-Light Dynamic Warm Fire/Torch/Lava Pool, and Seamless Endless Outer Horizon Skirt!

import { CompressedSource, CubeTexture } from 'pixi.js';
import {
  Container3D,
  FlatMaterial,
  Geometry3D,
  Material3D,
  Mesh3D,
  PointLight,
  SphereGeometry,
  srgbToLinear,
} from '@pixi/3d';
import type { BaseMaterial3D, ShaderBit } from '@pixi/3d';
import { hexToLinearTuple } from './materials.js';

export type EnvCubePreset =
  | 'day'
  | 'cavern'
  | 'volcanic'
  | 'tzhaar'
  | 'glacial'
  | 'slayer'
  | 'mole'
  | 'taverley'
  | 'barrows'
  | 'zanaris';

export interface BiomeAtmosphere {
  zenithHex: string;
  midSkyHex: string;
  horizonHex: string;
  fogHex: string;
  fogStart: number;
  fogEnd: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  cloudOpacity: number;
  isUnderground: boolean;
  envPreset?: EnvCubePreset;
  ambientColor?: string;
  ambientBoost?: number;
}

export function resolveBiomeAtmosphere(biome: string, zoneId: string, classicBlack: boolean): BiomeAtmosphere {
  const base = resolveBaseBiomeAtmosphere(biome, zoneId);
  if (classicBlack) {
    // Classic 2007 Black Skybox: pitch-black sky & far-edge void while keeping near overworld terrain,
    // water, buildings & characters 100% warmly sunlit (NEVER flip isUnderground=true on surface realms!).
    return {
      ...base,
      zenithHex: '#000000',
      midSkyHex: '#000000',
      horizonHex: '#000000',
      fogHex: '#000000',
      fogStart: base.isUnderground ? base.fogStart : 52,
      fogEnd: base.isUnderground ? base.fogEnd : 84,
      cloudOpacity: 0.0,
    };
  }
  return base;
}

function resolveBaseBiomeAtmosphere(biome: string, zoneId: string): BiomeAtmosphere {

  if (zoneId === 'asgarnian_ice_dungeon') {
    return {
      zenithHex: '#081320',
      midSkyHex: '#0F2234',
      horizonHex: '#18344C',
      fogHex: '#112538',
      fogStart: 20,
      fogEnd: 52,
      sunColor: '#BCE2FF',
      sunIntensity: 0.92,
      hemiSky: '#6CA8DC',
      hemiGround: '#2A3B4C',
      hemiIntensity: 0.68,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'taverley',
    };
  }

  // === WAVE 4 ICONIC BONUS REALM ATMOSPHERES (#464) ===
  if (zoneId === 'kbd_lair') {
    // Dramatic dark volcanic obsidian cavern w/ warm ember rim glow (keeps KBD & player crystal clear!)
    return {
      zenithHex: '#120605',
      midSkyHex: '#1D0A07',
      horizonHex: '#33120B',
      fogHex: '#230C08',
      fogStart: 22,
      fogEnd: 58,
      sunColor: '#FFBA86',
      sunIntensity: 1.08,
      hemiSky: '#863D26',
      hemiGround: '#401B12',
      hemiIntensity: 0.74,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'volcanic',
      ambientColor: '#FFB282',
      ambientBoost: 0.22,
    };
  }

  if (zoneId === 'giant_mole_lair') {
    // Dark earthy subterranean cavern w/ warm lantern visibility (Giant Mole & player always readable!)
    return {
      zenithHex: '#0E0B08',
      midSkyHex: '#17120C',
      horizonHex: '#261C12',
      fogHex: '#1B140E',
      fogStart: 20,
      fogEnd: 54,
      sunColor: '#FFE2B4',
      sunIntensity: 1.02,
      hemiSky: '#745B3E',
      hemiGround: '#3E2F20',
      hemiIntensity: 0.78,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'mole',
      ambientColor: '#FFD8A2',
      ambientBoost: 0.24,
    };
  }

  if (zoneId === 'taverley_dungeon') {
    // Cool deep-slate limestone cavern w/ faint crystalline blue underground bounce
    return {
      zenithHex: '#0A0F18',
      midSkyHex: '#111928',
      horizonHex: '#1C2A3E',
      fogHex: '#141E2E',
      fogStart: 22,
      fogEnd: 58,
      sunColor: '#C6DFFF',
      sunIntensity: 0.98,
      hemiSky: '#5C7FA8',
      hemiGround: '#2A3544',
      hemiIntensity: 0.74,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'taverley',
      ambientColor: '#9EC2EE',
      ambientBoost: 0.2,
    };
  }

  if (zoneId === 'barrows_crypt') {
    // Atmospheric Morytania mossy-slate crypt w/ eerie pale emerald-violet mist
    return {
      zenithHex: '#0A100F',
      midSkyHex: '#121E1B',
      horizonHex: '#1F322C',
      fogHex: '#172723',
      fogStart: 20,
      fogEnd: 52,
      sunColor: '#C6F2E0',
      sunIntensity: 1.0,
      hemiSky: '#528472',
      hemiGround: '#302540',
      hemiIntensity: 0.76,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'barrows',
      ambientColor: '#A4E2CE',
      ambientBoost: 0.22,
    };
  }

  if (zoneId === 'zanaris') {
    // Enchanting moonlit starlight teal-indigo fairy glade w/ luminous cyan/emerald ambient accents;
    // tight dreamy mist curve (19..41m) keeps glade/ring/bank/Dramen Tree crisp while completely
    // concealing neighboring underground realms across the void (#486)!
    return {
      zenithHex: '#0B1834',
      midSkyHex: '#163456',
      horizonHex: '#25546E',
      fogHex: '#1E465E',
      fogStart: 19,
      fogEnd: 41,
      sunColor: '#CCF6FF',
      sunIntensity: 1.55,
      hemiSky: '#68D4EA',
      hemiGround: '#2B5E54',
      hemiIntensity: 0.94,
      cloudOpacity: 0.28,
      isUnderground: false,
      envPreset: 'zanaris',
      ambientColor: '#8AEAF4',
      ambientBoost: 0.24,
    };
  }

  if (zoneId === 'warriors_guild') {
    // Crisp Asgarnian highland stone daylight
    return {
      zenithHex: '#438BE0',
      midSkyHex: '#84BFF0',
      horizonHex: '#DAEEFA',
      fogHex: '#C6E2F4',
      fogStart: 68,
      fogEnd: 145,
      sunColor: '#FFF7E4',
      sunIntensity: 2.2,
      hemiSky: '#C4E4FF',
      hemiGround: '#72766A',
      hemiIntensity: 0.98,
      cloudOpacity: 0.45,
      isUnderground: false,
      envPreset: 'day',
    };
  }

  // === WAVE 6 ENDGAME BOSS & SLAYER REALM ATMOSPHERES (#510) ===
  if (zoneId === 'tzhaar_fight_cave') {
    // Dramatic volcanic obsidian magma cavern w/ warm ember-orange rim & tight void-safe fog (19..43m)
    return {
      zenithHex: '#140604',
      midSkyHex: '#220A06',
      horizonHex: '#3C140A',
      fogHex: '#280C06',
      fogStart: 19,
      fogEnd: 43,
      sunColor: '#FFC084',
      sunIntensity: 1.15,
      hemiSky: '#984624',
      hemiGround: '#4A1E10',
      hemiIntensity: 0.78,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'tzhaar',
      ambientColor: '#FFB884',
      ambientBoost: 0.24,
    };
  }

  if (zoneId === 'god_wars_dungeon') {
    // Frosty ancient glacial Bandos citadel w/ crisp icy-blue mist, silver-blue rim & tight void-safe fog (19..44m)
    return {
      zenithHex: '#0C1826',
      midSkyHex: '#152A40',
      horizonHex: '#244564',
      fogHex: '#1B364E',
      fogStart: 19,
      fogEnd: 44,
      sunColor: '#D8EEFF',
      sunIntensity: 1.18,
      hemiSky: '#78B4E4',
      hemiGround: '#324658',
      hemiIntensity: 0.82,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'glacial',
      ambientColor: '#B8DCFA',
      ambientBoost: 0.24,
    };
  }

  if (zoneId === 'slayer_tower') {
    // Gothic Morytania dark-stone Slayer Tower w/ brooding plum-crimson mist & tight void-safe fog (18..42m)
    return {
      zenithHex: '#100814',
      midSkyHex: '#1C0E22',
      horizonHex: '#2E1630',
      fogHex: '#221026',
      fogStart: 18,
      fogEnd: 42,
      sunColor: '#F0C6D4',
      sunIntensity: 1.08,
      hemiSky: '#764A6A',
      hemiGround: '#3C2224',
      hemiIntensity: 0.78,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'slayer',
      ambientColor: '#DDAAB8',
      ambientBoost: 0.23,
    };
  }

  if (
    biome === 'cavern' ||
    zoneId.includes('cavern') ||
    zoneId.includes('dungeon') ||
    zoneId.includes('crypt') ||
    zoneId.includes('basement') ||
    zoneId.includes('sewer') ||
    zoneId.includes('stronghold') ||
    zoneId.includes('dwarven_mine')
  ) {
    // Crisp, atmospheric HDOS dungeon lighting (readable carved stone floors, corridors & monsters — NEVER pitch-black mud!)
    return {
      zenithHex: '#10141E',
      midSkyHex: '#181F2D',
      horizonHex: '#252F42',
      fogHex: '#1C2332',
      fogStart: 22,
      fogEnd: 54,
      sunColor: '#DCE8FA',
      sunIntensity: 1.24,
      hemiSky: '#7A92B4',
      hemiGround: '#4A4036',
      hemiIntensity: 0.88,
      cloudOpacity: 0.0,
      isUnderground: true,
      envPreset: 'cavern',
      ambientColor: '#D4DEF0',
      ambientBoost: 0.28,
    };
  }

  if (biome === 'altar' || zoneId.endsWith('_altar')) {
    if (zoneId === 'fire_altar') {
      return {
        zenithHex: '#3A1410',
        midSkyHex: '#6E2818',
        horizonHex: '#C45828',
        fogHex: '#8E3A1E',
        fogStart: 44,
        fogEnd: 102,
        sunColor: '#FFD0A0',
        sunIntensity: 1.9,
        hemiSky: '#FF9858',
        hemiGround: '#4A1E14',
        hemiIntensity: 0.85,
        cloudOpacity: 0.35,
        isUnderground: false,
      };
    }
    return {
      zenithHex: '#386EC8',
      midSkyHex: '#76B2EC',
      horizonHex: '#D8EEFF',
      fogHex: '#C6E4FA',
      fogStart: 54,
      fogEnd: 120,
      sunColor: '#FFF9EC',
      sunIntensity: 2.15,
      hemiSky: '#C4E4FF',
      hemiGround: '#6C7488',
      hemiIntensity: 0.98,
      cloudOpacity: 0.65,
      isUnderground: false,
    };
  }

  if (
    biome === 'snow' ||
    biome === 'arctic' ||
    zoneId.includes('frozen') ||
    zoneId.includes('ice_mountain') ||
    zoneId.includes('ice_plateau') ||
    zoneId.includes('trollheim') ||
    zoneId.includes('white_wolf')
  ) {
    return {
      zenithHex: '#6CA2D8',
      midSkyHex: '#A6CCE8',
      horizonHex: '#E4F0FA',
      fogHex: '#D8E8F4',
      fogStart: 62,
      fogEnd: 138,
      sunColor: '#F5FAFF',
      sunIntensity: 2.15,
      hemiSky: '#D8ECFF',
      hemiGround: '#8FA4B8',
      hemiIntensity: 1.02,
      cloudOpacity: 0.42,
      isUnderground: false,
    };
  }

  if (zoneId === 'wilderness' || biome === 'wilderness') {
    return {
      zenithHex: '#252128',
      midSkyHex: '#3A3238',
      horizonHex: '#593E3C',
      fogHex: '#46393A',
      fogStart: 52,
      fogEnd: 118,
      sunColor: '#E8B8A2',
      sunIntensity: 1.45,
      hemiSky: '#7A6C76',
      hemiGround: '#3B3430',
      hemiIntensity: 0.68,
      cloudOpacity: 0.45,
      isUnderground: false,
    };
  }

  if (biome === 'desert' || zoneId === 'al_kharid' || zoneId === 'duel_arena') {
    return {
      zenithHex: '#569CE0',
      midSkyHex: '#9AC9EC',
      horizonHex: '#E5D8B5',
      fogHex: '#DED0AD',
      fogStart: 62,
      fogEnd: 138,
      sunColor: '#FFF5D0',
      sunIntensity: 2.3,
      hemiSky: '#CFE6FF',
      hemiGround: '#C9B278',
      hemiIntensity: 1.0,
      cloudOpacity: 0.25,
      isUnderground: false,
    };
  }

  if (biome === 'swamp' || biome === 'spooky' || zoneId === 'lumbridge_swamp' || zoneId === 'draynor_manor') {
    return {
      zenithHex: '#425866',
      midSkyHex: '#667E8A',
      horizonHex: '#8C9E9A',
      fogHex: '#7A8D8A',
      fogStart: 46,
      fogEnd: 108,
      sunColor: '#DCE8DA',
      sunIntensity: 1.48,
      hemiSky: '#98B4BD',
      hemiGround: '#4A543E',
      hemiIntensity: 0.78,
      cloudOpacity: 0.5,
      isUnderground: false,
    };
  }

  if (
    zoneId === 'karamja' ||
    zoneId === 'port_sarim' ||
    zoneId === 'tutorial_island' ||
    biome === 'tropical' ||
    biome === 'island'
  ) {
    return {
      zenithHex: '#3A8CE0',
      midSkyHex: '#78C2F4',
      horizonHex: '#D2EEFA',
      fogHex: '#BFE4F5',
      fogStart: 68,
      fogEnd: 145,
      sunColor: '#FFF6DA',
      sunIntensity: 2.2,
      hemiSky: '#C4E8FF',
      hemiGround: '#6B7D4A',
      hemiIntensity: 0.98,
      cloudOpacity: 0.55,
      isUnderground: false,
    };
  }

  return {
    zenithHex: '#498ADB',
    midSkyHex: '#84BBE9',
    horizonHex: '#D4E8F7',
    fogHex: '#C2DDF0',
    fogStart: 68,
    fogEnd: 145,
    sunColor: '#FFF3D6',
    sunIntensity: 2.1,
    hemiSky: '#B8DCFF',
    hemiGround: '#6D6B48',
    hemiIntensity: 0.95,
    cloudOpacity: 0.52,
    isUnderground: false,
  };
}

// =========================================================================
// 1. PROCEDURAL HDR rg11b10ufloat STUDIO SKY IBL CUBEMAP
// =========================================================================

const _f32 = new Float32Array(1);
const _u32 = new Uint32Array(_f32.buffer);

function toUfloat(value: number, mantissaBits: number): number {
  if (!(value > 0)) return 0;
  _f32[0] = Math.min(value, 64512);
  const bits = _u32[0];
  const exp = ((bits >>> 23) & 0xff) - 112;
  if (exp <= 0) return 0;
  const shift = 23 - mantissaBits;
  return (
    ((exp << mantissaBits) | ((bits >>> shift) & ((1 << mantissaBits) - 1))) +
    ((bits >>> (shift - 1)) & 1)
  );
}

function packRg11b10(rgb: Float32Array, texels: number): Uint32Array {
  const out = new Uint32Array(texels);
  for (let i = 0; i < texels; i++) {
    out[i] =
      (toUfloat(rgb[i * 3], 6) |
        (toUfloat(rgb[i * 3 + 1], 6) << 11) |
        (toUfloat(rgb[i * 3 + 2], 5) << 22)) >>>
      0;
  }
  return out;
}

function halveFace(rgb: Float32Array, size: number): void {
  const half = size >> 1;
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const a = (y * 2 * size + x * 2) * 3;
      const b = a + size * 3;
      const o = (y * half + x) * 3;
      for (let c = 0; c < 3; c++) {
        rgb[o + c] = 0.25 * (rgb[a + c] + rgb[a + 3 + c] + rgb[b + c] + rgb[b + 3 + c]);
      }
    }
  }
}

/**
 * Generate a 32x32 6-face rg11b10ufloat HDR studio sky cubemap (~32KB, < 2ms boot CPU)
 * so metallic Bronze->Dragon armor, kiteshields, weapons & gold domes gleam under @pixi/3d IBL!
 */
export function createHdosHdrCubeTexture(faceSize = 32): CubeTexture {
  const sources: CompressedSource[] = [];
  const rgb = new Float32Array(faceSize * faceSize * 3);
  const sunLen = Math.hypot(-0.55, 0.72, -0.45);
  const sx = -0.55 / sunLen;
  const sy = 0.72 / sunLen;
  const sz = -0.45 / sunLen;

  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < faceSize; y++) {
      const t = ((y + 0.5) / faceSize) * 2 - 1;
      for (let x = 0; x < faceSize; x++) {
        const s = ((x + 0.5) / faceSize) * 2 - 1;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (face === 0) {
          dx = 1;
          dy = -t;
          dz = -s;
        } else if (face === 1) {
          dx = -1;
          dy = -t;
          dz = s;
        } else if (face === 2) {
          dx = s;
          dy = 1;
          dz = t;
        } else if (face === 3) {
          dx = s;
          dy = -1;
          dz = -t;
        } else if (face === 4) {
          dx = s;
          dy = -t;
          dz = 1;
        } else {
          dx = -s;
          dy = -t;
          dz = -1;
        }
        const inv = 1 / Math.hypot(dx, dy, dz);
        dx *= inv;
        dy *= inv;
        dz *= inv;

        let r: number;
        let g: number;
        let b: number;
        // Physically balanced ambient IBL radiance so shadowed areas keep rich contrast
        // while metallic armor, weapons & glazed castle windows gleam with a tight sun specular!
        if (dy >= 0) {
          const k = Math.pow(dy, 0.65);
          r = 0.34 + (0.14 - 0.34) * k;
          g = 0.42 + (0.28 - 0.42) * k;
          b = 0.50 + (0.48 - 0.50) * k;
        } else {
          const k = Math.pow(-dy, 0.45);
          r = 0.14 + (0.07 - 0.14) * k;
          g = 0.15 + (0.08 - 0.15) * k;
          b = 0.12 + (0.06 - 0.12) * k;
        }
        const sunBoost = Math.pow(Math.max(dx * sx + dy * sy + dz * sz, 0), 36);
        const o = (y * faceSize + x) * 3;
        rgb[o] = r + 2.2 * sunBoost;
        rgb[o + 1] = g + 1.95 * sunBoost;
        rgb[o + 2] = b + 1.45 * sunBoost;
      }
    }

    const levels: Uint32Array[] = [packRg11b10(rgb, faceSize * faceSize)];
    for (let szStep = faceSize; szStep > 1; szStep >>= 1) {
      halveFace(rgb, szStep);
      levels.push(packRg11b10(rgb, (szStep >> 1) ** 2));
    }
    sources.push(
      new CompressedSource({
        resource: levels,
        format: 'rg11b10ufloat',
        width: faceSize,
        height: faceSize,
      })
    );
  }

  return CubeTexture.from({
    faces: {
      right: sources[0],
      left: sources[1],
      top: sources[2],
      bottom: sources[3],
      front: sources[4],
      back: sources[5],
    },
    mipLevelCount: sources[0].mipLevelCount,
  });
}

// =========================================================================
// 2. DUAL WGSL+GLSL HDOS SKY DOME + 4-OCTAVE FBM DRIFTING CLOUDS
// =========================================================================

export const hdosSkyDomeBit: ShaderBit = {
  name: 'hdosSkyDome',
  interStage: { vLocalDir: 'vec3<f32>' },
  bindings: {
    material: {
      zenith: 'vec4<f32>',
      midSky: 'vec4<f32>',
      horizon: 'vec4<f32>',
      sunDir: 'vec4<f32>',
      cloudOpacity: 'f32',
      elapsedTime: 'f32',
    },
  },
  gpu: {
    header: /* wgsl */ `
fn skyHash21(p_in: vec2<f32>) -> f32 {
  var p = fract(p_in * vec2<f32>(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
fn skyNoise2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(skyHash21(i), skyHash21(i + vec2<f32>(1.0, 0.0)), f.x),
    mix(skyHash21(i + vec2<f32>(0.0, 1.0)), skyHash21(i + vec2<f32>(1.0, 1.0)), f.x),
    f.y
  );
}
fn skyFbm(p_in: vec2<f32>) -> f32 {
  var p = p_in;
  var s = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) {
    s += skyNoise2(p) * a;
    p *= 2.04;
    a *= 0.5;
  }
  return s;
}
`,
    vertex: { end: '{ output.vLocalDir = normalize(position.xyz); }' },
    fragment: {
      material: /* wgsl */ `{
  let dir = normalize(input.vLocalDir);
  let h = clamp(dir.y, 0.0, 1.0);
  var col = mix(material.horizon.rgb, material.midSky.rgb, smoothstep(0.0, 0.34, h));
  col = mix(col, material.zenith.rgb, smoothstep(0.28, 0.85, h));
  let sunDot = max(dot(dir, normalize(material.sunDir.xyz)), 0.0);
  let dayMask = step(0.01, material.cloudOpacity + 0.2);
  col += vec3<f32>(1.0, 0.92, 0.72) * pow(sunDot, 12.0) * 0.25 * dayMask;
  col += vec3<f32>(1.0, 0.97, 0.85) * pow(sunDot, 220.0) * 0.85 * dayMask;
  if (material.cloudOpacity > 0.01 && dir.y > 0.04) {
    let t = material.elapsedTime;
    let cloudUV = dir.xz / (dir.y + 0.22) * 1.45 + vec2<f32>(t * 0.011, t * 0.005);
    let n = skyFbm(cloudUV);
    let cloud = smoothstep(0.49, 0.76, n) * smoothstep(0.04, 0.24, dir.y) * material.cloudOpacity;
    let cloudCol = mix(material.horizon.rgb * 1.08, vec3<f32>(1.0, 0.99, 0.96), 0.75);
    col = mix(col, cloudCol, clamp(cloud, 0.0, 0.88));
  }
  albedo = decodeColor(max(col, vec3<f32>(0.0)));
}`,
    },
  },
  gl: {
    header: /* glsl */ `
float skyHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float skyNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(skyHash21(i), skyHash21(i + vec2(1.0, 0.0)), f.x),
    mix(skyHash21(i + vec2(0.0, 1.0)), skyHash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float skyFbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += skyNoise2(p) * a;
    p *= 2.04;
    a *= 0.5;
  }
  return s;
}
`,
    vertex: { end: '{ vLocalDir = normalize(position.xyz); }' },
    fragment: {
      material: /* glsl */ `{
  vec3 dir = normalize(vLocalDir);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(material.horizon.rgb, material.midSky.rgb, smoothstep(0.0, 0.34, h));
  col = mix(col, material.zenith.rgb, smoothstep(0.28, 0.85, h));
  float sunDot = max(dot(dir, normalize(material.sunDir.xyz)), 0.0);
  float dayMask = step(0.01, material.cloudOpacity + 0.2);
  col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 12.0) * 0.25 * dayMask;
  col += vec3(1.0, 0.97, 0.85) * pow(sunDot, 220.0) * 0.85 * dayMask;
  if (material.cloudOpacity > 0.01 && dir.y > 0.04) {
    float t = material.elapsedTime;
    vec2 cloudUV = dir.xz / (dir.y + 0.22) * 1.45 + vec2(t * 0.011, t * 0.005);
    float n = skyFbm(cloudUV);
    float cloud = smoothstep(0.49, 0.76, n) * smoothstep(0.04, 0.24, dir.y) * material.cloudOpacity;
    vec3 cloudCol = mix(material.horizon.rgb * 1.08, vec3(1.0, 0.99, 0.96), 0.75);
    col = mix(col, cloudCol, clamp(cloud, 0.0, 0.88));
  }
  albedo = decodeColor(max(col, vec3(0.0)));
}`,
    },
  },
};

export class HdosSkyDome {
  public readonly mesh: Mesh3D;
  private readonly geometry: SphereGeometry;
  private readonly material: FlatMaterial;
  private readonly vecScratch = new Float32Array(4);

  constructor() {
    this.geometry = new SphereGeometry({ radius: 1180, widthSegments: 24, heightSegments: 16 });
    this.material = new FlatMaterial({
      label: 'HDOS_SkyDomeMat',
      doubleSided: true,
      fog: false,
      extraBits: [hdosSkyDomeBit],
    });
    this.material.state.depthMask = false;

    const sunLen = Math.hypot(-42, 68, -36);
    this.material.data.sunDir = [-42 / sunLen, 68 / sunLen, -36 / sunLen, 0];
    this.material.data.zenith = [0.286, 0.541, 0.859, 1];
    this.material.data.midSky = [0.518, 0.733, 0.914, 1];
    this.material.data.horizon = [0.831, 0.91, 0.969, 1];
    this.material.data.cloudOpacity = 0.52;
    this.material.data.elapsedTime = 0;

    this.mesh = new Mesh3D({
      label: 'HDOS_SkyDome',
      geometry: this.geometry,
      material: this.material,
      castShadow: false,
      receiveShadow: false,
    });
  }

  public update(
    elapsedSec: number,
    camX: number,
    camZ: number,
    zenith: readonly [number, number, number],
    midSky: readonly [number, number, number],
    horizon: readonly [number, number, number],
    cloudOpacity: number,
    visible: boolean
  ): void {
    this.mesh.visible = visible;
    if (!visible) return;
    this.mesh.position.set(camX, 0, camZ);
    const v = this.vecScratch;
    v[3] = 1;
    v[0] = zenith[0];
    v[1] = zenith[1];
    v[2] = zenith[2];
    this.material.data.zenith = v;
    v[0] = midSky[0];
    v[1] = midSky[1];
    v[2] = midSky[2];
    this.material.data.midSky = v;
    v[0] = horizon[0];
    v[1] = horizon[1];
    v[2] = horizon[2];
    this.material.data.horizon = v;
    this.material.data.cloudOpacity = cloudOpacity;
    this.material.data.elapsedTime = elapsedSec;
  }

  public dispose(): void {
    this.mesh.destroy({ geometry: true, material: true });
  }
}

// =========================================================================
// 3. DUAL WGSL+GLSL HDOS REFLECTIVE FRESNEL ANIMATED WATER & CLASSIC WATER
// =========================================================================

export const hdosWaterBit: ShaderBit = {
  name: 'hdosWater',
  interStage: { vShore: 'f32', vMurky: 'f32' },
  bindings: {
    material: {
      sunDir: 'vec4<f32>',
      skyColor: 'vec4<f32>',
      dhFocus: 'vec4<f32>', // [focusX, focusZ, dhActive (0|1), 0]
      elapsedTime: 'f32',
    },
  },
  gpu: {
    header: /* wgsl */ `
fn waterWaveHeight(p: vec2<f32>, t: f32) -> f32 {
  let w1 = sin(dot(p, vec2<f32>(2.4, 1.45)) + t * 1.65) * 0.28;
  let w2 = sin(dot(p, vec2<f32>(-1.65, 3.05)) - t * 2.05 + w1 * 0.85) * 0.22;
  let w3 = sin(dot(p, vec2<f32>(4.25, -3.45)) + t * 2.75) * 0.13;
  let w4 = cos(dot(p, vec2<f32>(-5.8, -4.55)) - t * 3.4) * 0.08;
  return w1 + w2 + w3 + w4;
}
`,
    vertex: {
      afterTransform: /* wgsl */ `{
  let t = material.elapsedTime;
  let shore = clamp(normal.x, 0.0, 1.0);
  let murky = clamp(normal.z, 0.0, 1.0);
  let w1 = sin(worldPosition.x * 1.15 + t * 1.85) * cos(worldPosition.z * 0.95 + t * 1.35);
  let w2 = sin((worldPosition.x * 0.65 - worldPosition.z * 0.82) + t * 2.25);
  worldPosition.y += (w1 * 0.024 + w2 * 0.014) * (1.0 - shore * 0.82) * (1.0 - murky * 0.55);
  clipPosition = camera.uViewProjectionMatrix * worldPosition;
  output.vShore = shore;
  output.vMurky = murky;
}`,
    },
    fragment: {
      material: /* wgsl */ `{
  var dhFade = 1.0;
  if (material.dhFocus.z > 0.5) {
    let dhDist = length(input.vPosition.xz - material.dhFocus.xy);
    dhFade = 1.0 - smoothstep(76.0, 88.0, dhDist);
    if (dhFade <= 0.01) { discard; }
  }
  let p = input.vPosition.xz;
  let t = material.elapsedTime;
  let camVec = camera.uCameraPosition.xyz - input.vPosition;
  let camDist = length(camVec);
  let V = camVec / max(camDist, 0.0001);
  // Distance MIP attenuation prevents high-frequency wave/caustic zebra moire banding on coastal ocean!
  let detailMip = 1.0 - smoothstep(26.0, 74.0, camDist) * 0.84;
  let eps = 0.085;
  let hC = waterWaveHeight(p, t);
  let hX = waterWaveHeight(p + vec2<f32>(eps, 0.0), t);
  let hZ = waterWaveHeight(p + vec2<f32>(0.0, eps), t);
  let murky = input.vMurky;
  let rippleStrength = mix(0.42, 0.24, murky) * detailMip;
  let N = normalize(vec3<f32>((hC - hX) * rippleStrength, 1.0, (hC - hZ) * rippleStrength));
  let L = normalize(material.sunDir.xyz);
  // Dedicated shallower glint vector + steep-pitch attenuation prevents high-angle aerial mirror-white glare! (#685)
  let Lglint = normalize(vec3<f32>(-0.62, 0.44, -0.65));
  let H = normalize(Lglint + V);
  let fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
  let shore = input.vShore;
  // Hue-faithful HDOS water absorption (cobalt-turquoise rivers/oceans, rich moody boggy teal-emerald swamps & sewers!)
  let deepCol = albedo * vec3<f32>(0.36, 0.56, 0.72) + albedo * 0.12;
  let shallowCol = albedo * vec3<f32>(0.58, 0.94, 0.96) + albedo * 0.18;
  var baseWater = mix(deepCol, shallowCol, smoothstep(0.08, 0.86, shore) * mix(0.76, 0.44, murky));
  let waveShade = clamp(0.87 + dot(N, L) * 0.22, 0.78, 1.10);
  baseWater *= waveShade;
  let c1 = sin(dot(p, vec2<f32>(3.4, 2.15)) + t * 1.9 + hC * 1.5);
  let c2 = sin(dot(p, vec2<f32>(-2.55, 4.1)) - t * 1.55);
  let caustic = pow(max(0.0, c1 * c2), 2.0) * detailMip;
  baseWater += albedo * vec3<f32>(0.20, 0.34, 0.38) * caustic * (0.24 + shore * 0.30) * (1.0 - murky * 0.55);
  // Clamp swamp/sewer reflection <= 0.10 & clear water <= 0.32 so high-pitch views NEVER wash ponds white!
  let skyReflect = decodeColor(max(material.skyColor.rgb, vec3<f32>(0.0))) * 0.52;
  let maxReflect = mix(0.32, 0.10, murky);
  let reflectAmt = clamp(fresnel * mix(0.34, 0.09, murky) + mix(0.04, 0.015, murky), 0.0, maxReflect);
  var waterCol = mix(baseWater, skyReflect, reflectAmt);
  // Subtle crisp sunlit sparkles capped cleanly below bloom threshold (zero blinding white snow-pond glare!)
  let steepFade = 1.0 - smoothstep(0.64, 0.92, V.y) * 0.74;
  let rawSpec = pow(max(dot(N, H), 0.0), 190.0) * 0.52 + pow(max(dot(N, H), 0.0), 64.0) * 0.04;
  let spec = min(rawSpec * steepFade * (1.0 - murky * 0.85) * (0.35 + 0.65 * detailMip), 0.36);
  waterCol += vec3<f32>(0.98, 0.95, 0.86) * spec;
  let foamWave = sin(dot(p, vec2<f32>(3.5, 2.6)) + t * 2.9) * 0.065;
  let shoreBand = smoothstep(0.68, 0.88, shore + foamWave) * (1.0 - smoothstep(0.93, 0.995, shore));
  let foam = shoreBand * mix(0.30, 0.08, murky);
  waterCol = mix(waterCol, mix(vec3<f32>(0.84, 0.94, 0.98), vec3<f32>(0.42, 0.58, 0.52), murky), foam);
  let shoreFade = 1.0 - smoothstep(0.86, 0.995, shore) * 0.32;
  albedo = waterCol;
  alpha = mix(mix(0.85, 0.92, murky), 0.96, fresnel + foam * 0.32) * shoreFade * dhFade;
}`,
    },
  },
  gl: {
    header: /* glsl */ `
float waterWaveHeight(vec2 p, float t) {
  float w1 = sin(dot(p, vec2(2.4, 1.45)) + t * 1.65) * 0.28;
  float w2 = sin(dot(p, vec2(-1.65, 3.05)) - t * 2.05 + w1 * 0.85) * 0.22;
  float w3 = sin(dot(p, vec2(4.25, -3.45)) + t * 2.75) * 0.13;
  float w4 = cos(dot(p, vec2(-5.8, -4.55)) - t * 3.4) * 0.08;
  return w1 + w2 + w3 + w4;
}
`,
    vertex: {
      afterTransform: /* glsl */ `{
  float t = material.elapsedTime;
  float shore = clamp(normal.x, 0.0, 1.0);
  float murky = clamp(normal.z, 0.0, 1.0);
  float w1 = sin(worldPosition.x * 1.15 + t * 1.85) * cos(worldPosition.z * 0.95 + t * 1.35);
  float w2 = sin((worldPosition.x * 0.65 - worldPosition.z * 0.82) + t * 2.25);
  worldPosition.y += (w1 * 0.024 + w2 * 0.014) * (1.0 - shore * 0.82) * (1.0 - murky * 0.55);
  gl_Position = uViewProjectionMatrix * worldPosition;
  vShore = shore;
  vMurky = murky;
}`,
    },
    fragment: {
      material: /* glsl */ `{
  float dhFade = 1.0;
  if (material.dhFocus.z > 0.5) {
    float dhDist = length(vPosition.xz - material.dhFocus.xy);
    dhFade = 1.0 - smoothstep(76.0, 88.0, dhDist);
    if (dhFade <= 0.01) { discard; }
  }
  vec2 p = vPosition.xz;
  float t = material.elapsedTime;
  vec3 camVec = uCameraPosition.xyz - vPosition;
  float camDist = length(camVec);
  vec3 V = camVec / max(camDist, 0.0001);
  float detailMip = 1.0 - smoothstep(26.0, 74.0, camDist) * 0.84;
  float eps = 0.085;
  float hC = waterWaveHeight(p, t);
  float hX = waterWaveHeight(p + vec2(eps, 0.0), t);
  float hZ = waterWaveHeight(p + vec2(0.0, eps), t);
  float murky = vMurky;
  float rippleStrength = mix(0.42, 0.24, murky) * detailMip;
  vec3 N = normalize(vec3((hC - hX) * rippleStrength, 1.0, (hC - hZ) * rippleStrength));
  vec3 L = normalize(material.sunDir.xyz);
  vec3 Lglint = normalize(vec3(-0.62, 0.44, -0.65));
  vec3 H = normalize(Lglint + V);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
  float shore = vShore;
  vec3 deepCol = albedo * vec3(0.36, 0.56, 0.72) + albedo * 0.12;
  vec3 shallowCol = albedo * vec3(0.58, 0.94, 0.96) + albedo * 0.18;
  vec3 baseWater = mix(deepCol, shallowCol, smoothstep(0.08, 0.86, shore) * mix(0.76, 0.44, murky));
  float waveShade = clamp(0.87 + dot(N, L) * 0.22, 0.78, 1.10);
  baseWater *= waveShade;
  float c1 = sin(dot(p, vec2(3.4, 2.15)) + t * 1.9 + hC * 1.5);
  float c2 = sin(dot(p, vec2(-2.55, 4.1)) - t * 1.55);
  float caustic = pow(max(0.0, c1 * c2), 2.0) * detailMip;
  baseWater += albedo * vec3(0.20, 0.34, 0.38) * caustic * (0.24 + shore * 0.30) * (1.0 - murky * 0.55);
  vec3 skyReflect = decodeColor(max(material.skyColor.rgb, vec3(0.0))) * 0.52;
  float maxReflect = mix(0.32, 0.10, murky);
  float reflectAmt = clamp(fresnel * mix(0.34, 0.09, murky) + mix(0.04, 0.015, murky), 0.0, maxReflect);
  vec3 waterCol = mix(baseWater, skyReflect, reflectAmt);
  float steepFade = 1.0 - smoothstep(0.64, 0.92, V.y) * 0.74;
  float rawSpec = pow(max(dot(N, H), 0.0), 190.0) * 0.52 + pow(max(dot(N, H), 0.0), 64.0) * 0.04;
  float spec = min(rawSpec * steepFade * (1.0 - murky * 0.85) * (0.35 + 0.65 * detailMip), 0.36);
  waterCol += vec3(0.98, 0.95, 0.86) * spec;
  float foamWave = sin(dot(p, vec2(3.5, 2.6)) + t * 2.9) * 0.065;
  float shoreBand = smoothstep(0.68, 0.88, shore + foamWave) * (1.0 - smoothstep(0.93, 0.995, shore));
  float foam = shoreBand * mix(0.30, 0.08, murky);
  waterCol = mix(waterCol, mix(vec3(0.84, 0.94, 0.98), vec3(0.42, 0.58, 0.52), murky), foam);
  float shoreFade = 1.0 - smoothstep(0.86, 0.995, shore) * 0.32;
  albedo = waterCol;
  alpha = mix(mix(0.85, 0.92, murky), 0.96, fresnel + foam * 0.32) * shoreFade * dhFade;
}`,
    },
  },
};

export const classicWaterBit: ShaderBit = {
  name: 'osrsClassicWater',
  interStage: { vWaveLift: 'f32', vShore: 'f32', vMurky: 'f32' },
  bindings: {
    material: { elapsedTime: 'f32' },
  },
  gpu: {
    vertex: {
      afterTransform: /* wgsl */ `{
  let t = material.elapsedTime;
  let shore = clamp(normal.x, 0.0, 1.0);
  let murky = clamp(normal.z, 0.0, 1.0);
  let w1 = sin(worldPosition.x * 1.15 + t * 1.85) * cos(worldPosition.z * 0.95 + t * 1.35);
  let w2 = sin((worldPosition.x - worldPosition.z) * 0.72 + t * 2.3);
  let wave = (w1 * 0.042 + w2 * 0.022) * (1.0 - shore * 0.72);
  worldPosition.y += wave;
  clipPosition = camera.uViewProjectionMatrix * worldPosition;
  output.vWaveLift = wave;
  output.vShore = shore;
  output.vMurky = murky;
}`,
    },
    fragment: {
      material: /* wgsl */ `{
  let p = input.vPosition.xz;
  let t = material.elapsedTime;
  let shore = input.vShore;
  let murky = input.vMurky;
  // Crisp animated 2007 classic water ripple texture bands + gentle shoreline turquoise lift!
  let r1 = sin(p.x * 3.1 + p.y * 1.9 + t * 2.2) * cos(p.x * 1.7 - p.y * 2.8 - t * 1.7);
  let r2 = sin(p.x * 5.4 - p.y * 4.2 + t * 2.9);
  let ripple = smoothstep(0.32, 0.88, r1 * 0.6 + r2 * 0.4) * (1.0 - murky * 0.55);
  let shallowTint = mix(vec3<f32>(1.04, 1.16, 1.24), vec3<f32>(0.96, 1.04, 0.98), murky);
  var col = albedo * mix(vec3<f32>(0.92, 1.02, 1.12), shallowTint, smoothstep(0.12, 0.85, shore));
  col *= (1.06 + input.vWaveLift * 2.4 + ripple * 0.24);
  let foam = smoothstep(0.76, 0.94, shore) * (1.0 - smoothstep(0.95, 0.995, shore)) * (1.0 - murky * 0.75);
  col = mix(col, vec3<f32>(0.78, 0.90, 0.96), foam * 0.34);
  albedo = col;
  alpha = mix(0.86, 0.93, murky) * (1.0 - smoothstep(0.88, 0.995, shore) * 0.28);
}`,
    },
  },
  gl: {
    vertex: {
      afterTransform: /* glsl */ `{
  float t = material.elapsedTime;
  float shore = clamp(normal.x, 0.0, 1.0);
  float murky = clamp(normal.z, 0.0, 1.0);
  float w1 = sin(worldPosition.x * 1.15 + t * 1.85) * cos(worldPosition.z * 0.95 + t * 1.35);
  float w2 = sin((worldPosition.x - worldPosition.z) * 0.72 + t * 2.3);
  float wave = (w1 * 0.042 + w2 * 0.022) * (1.0 - shore * 0.72);
  worldPosition.y += wave;
  gl_Position = uViewProjectionMatrix * worldPosition;
  vWaveLift = wave;
  vShore = shore;
  vMurky = murky;
}`,
    },
    fragment: {
      material: /* glsl */ `{
  vec2 p = vPosition.xz;
  float t = material.elapsedTime;
  float shore = vShore;
  float murky = vMurky;
  float r1 = sin(p.x * 3.1 + p.y * 1.9 + t * 2.2) * cos(p.x * 1.7 - p.y * 2.8 - t * 1.7);
  float r2 = sin(p.x * 5.4 - p.y * 4.2 + t * 2.9);
  float ripple = smoothstep(0.32, 0.88, r1 * 0.6 + r2 * 0.4) * (1.0 - murky * 0.55);
  vec3 shallowTint = mix(vec3(1.04, 1.16, 1.24), vec3(0.96, 1.04, 0.98), murky);
  vec3 col = albedo * mix(vec3(0.92, 1.02, 1.12), shallowTint, smoothstep(0.12, 0.85, shore));
  col *= (1.06 + vWaveLift * 2.4 + ripple * 0.24);
  float foam = smoothstep(0.76, 0.94, shore) * (1.0 - smoothstep(0.95, 0.995, shore)) * (1.0 - murky * 0.75);
  col = mix(col, vec3(0.78, 0.90, 0.96), foam * 0.34);
  albedo = col;
  alpha = mix(0.86, 0.93, murky) * (1.0 - smoothstep(0.88, 0.995, shore) * 0.28);
}`,
    },
  },
};

export interface HdosWaterShaderHandle {
  material: FlatMaterial;
  setAtmosphere: (skyRgb: readonly [number, number, number]) => void;
  setDistantHorizonsFocus: (fx: number, fz: number, active: boolean) => void;
  setTime: (t: number) => void;
  dispose: () => void;
}

export function createHdosWaterShaderMaterial(): HdosWaterShaderHandle {
  const material = new FlatMaterial({
    label: 'HDOS_WaterMat',
    alphaMode: 'blend',
    vertexColors: true,
    fog: true,
    extraBits: [hdosWaterBit],
  });
  material.state.depthMask = false;

  const sunLen = Math.hypot(-42, 68, -36);
  material.data.sunDir = [-42 / sunLen, 68 / sunLen, -36 / sunLen, 0];
  material.data.skyColor = [0.62, 0.816, 0.961, 1];
  const dhFocusBuf = new Float32Array([450, 823, 0, 0]);
  material.data.dhFocus = dhFocusBuf;
  material.data.elapsedTime = 0;

  const scratch = new Float32Array(4);
  return {
    material,
    setAtmosphere(skyRgb) {
      scratch[0] = skyRgb[0];
      scratch[1] = skyRgb[1];
      scratch[2] = skyRgb[2];
      scratch[3] = 1;
      material.data.skyColor = scratch;
    },
    setDistantHorizonsFocus(fx, fz, active) {
      dhFocusBuf[0] = fx;
      dhFocusBuf[1] = fz;
      dhFocusBuf[2] = active ? 1 : 0;
      material.data.dhFocus = dhFocusBuf;
    },
    setTime(t: number) {
      material.data.elapsedTime = t;
    },
    dispose() {
      material.destroy();
    },
  };
}

export interface ClassicWaterMaterialHandle {
  material: Material3D;
  setTime: (t: number) => void;
  dispose: () => void;
}

export function createClassicWaterMaterial(): ClassicWaterMaterialHandle {
  const material = new Material3D({
    label: 'OSRS_ClassicWaterMat',
    baseColor: 0xffffff,
    vertexColors: true,
    flatShading: true,
    alphaMode: 'blend',
    alpha: 0.88,
    roughness: 0.92,
    metallic: 0.0,
    specular: { factor: 0.05 },
    fog: true,
    extraBits: [classicWaterBit],
  });
  material.state.depthMask = false;
  material.data.elapsedTime = 0;

  return {
    material,
    setTime(t: number) {
      material.data.elapsedTime = t;
    },
    dispose() {
      material.destroy();
    },
  };
}

// =========================================================================
// 4. 6-LIGHT DYNAMIC WARM FIRE / TORCH / LAVA POINT LIGHT POOL
// =========================================================================

export interface WarmLightEmitter {
  x: number;
  y: number;
  z: number;
  plane: number;
  color: number;
  intensity: number;
  distance: number;
  phase: number;
}

interface LightCandidate {
  emitter: WarmLightEmitter;
  distSq: number;
}

function compareLightCandidates(a: LightCandidate, b: LightCandidate): number {
  return a.distSq - b.distSq;
}

export class DynamicLightPool {
  public readonly group = new Container3D({ label: 'HDOS_WarmLightPool' });
  private readonly lights: PointLight[] = [];
  private readonly staticEmitters: WarmLightEmitter[] = [];
  private readonly dynamicEmitters = new Map<number, WarmLightEmitter>();
  private readonly activeSlots: (WarmLightEmitter | null)[] = [];
  private readonly candPool: LightCandidate[] = [];
  private readonly candBuf: LightCandidate[] = [];
  private enabled = true;
  private lastAssignMs = 0;

  constructor(poolSize = 14) {
    for (let i = 0; i < poolSize; i++) {
      const l = new PointLight({
        label: `WarmLight_${i}`,
        color: 0xff9638,
        intensity: 0,
        range: 12,
        radius: 0.6,
        castShadow: false,
      });
      l.visible = false;
      this.lights.push(l);
      this.activeSlots.push(null);
      this.group.addChild(l);
    }
  }

  public addStaticEmitter(emitter: WarmLightEmitter): void {
    this.staticEmitters.push(emitter);
  }

  public setDynamicEmitter(id: number, emitter: WarmLightEmitter): void {
    this.dynamicEmitters.set(id, emitter);
  }

  public removeDynamicEmitter(id: number): void {
    this.dynamicEmitters.delete(id);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (let i = 0; i < this.lights.length; i++) {
        this.lights[i].visible = false;
        this.lights[i].intensity = 0;
      }
    }
  }

  public update(elapsedSec: number, focusX: number, focusZ: number, activePlane: number): void {
    if (!this.enabled) return;

    const now = performance.now();
    if (now - this.lastAssignMs >= 160) {
      this.lastAssignMs = now;
      const maxRangeSq = 34 * 34;
      let count = 0;

      const pushCand = (e: WarmLightEmitter, dSq: number) => {
        let slot = this.candPool[count];
        if (!slot) {
          slot = { emitter: e, distSq: dSq };
          this.candPool[count] = slot;
        } else {
          slot.emitter = e;
          slot.distSq = dSq;
        }
        this.candBuf[count] = slot;
        count++;
      };

      for (let i = 0; i < this.staticEmitters.length; i++) {
        const e = this.staticEmitters[i];
        if (e.plane > activePlane) continue;
        const dx = e.x - focusX;
        const dz = e.z - focusZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= maxRangeSq) pushCand(e, dSq);
      }
      for (const e of this.dynamicEmitters.values()) {
        if (e.plane > activePlane) continue;
        const dx = e.x - focusX;
        const dz = e.z - focusZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= maxRangeSq) pushCand(e, dSq);
      }

      this.candBuf.length = count;
      this.candBuf.sort(compareLightCandidates);

      for (let i = 0; i < this.lights.length; i++) {
        const chosen = i < count ? this.candBuf[i].emitter : null;
        this.activeSlots[i] = chosen;
        const l = this.lights[i];
        if (!chosen) {
          l.visible = false;
          l.intensity = 0;
        } else {
          l.visible = true;
          l.color = chosen.color;
          l.range = chosen.distance;
          l.position.set(chosen.x, chosen.y, chosen.z);
        }
      }
    }

    for (let i = 0; i < this.lights.length; i++) {
      const slot = this.activeSlots[i];
      if (!slot) continue;
      const flicker =
        0.88 +
        Math.sin(elapsedSec * 11.5 + slot.phase) * 0.08 +
        Math.sin(elapsedSec * 19.3 + slot.phase * 2.1) * 0.05;
      this.lights[i].intensity = slot.intensity * flicker;
    }
  }

  public dispose(): void {
    this.staticEmitters.length = 0;
    this.dynamicEmitters.clear();
    this.candBuf.length = 0;
    this.candPool.length = 0;
    this.group.destroy({ children: true });
  }
}

// =========================================================================
// 5. SEAMLESS ENDLESS OUTER HORIZON SKIRT + NORTHERN MOUNTAIN RIDGE
// =========================================================================

function buildSubdividedXZGrid(
  width: number,
  depth: number,
  segX: number,
  segZ: number,
  vertFn: (
    lx: number,
    lz: number,
    outPos: [number, number, number],
    outNorm: [number, number, number],
    outColLin: [number, number, number]
  ) => void
): Geometry3D {
  const vxCount = segX + 1;
  const vzCount = segZ + 1;
  const count = vxCount * vzCount;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 4);
  const indices = new Uint16Array(segX * segZ * 6);

  const p: [number, number, number] = [0, 0, 0];
  const n: [number, number, number] = [0, 1, 0];
  const c: [number, number, number] = [1, 1, 1];

  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const lz = (vz - 0.5) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const lx = (ux - 0.5) * width;
      vertFn(lx, lz, p, n, c);
      const vi = iz * vxCount + ix;
      positions[vi * 3] = p[0];
      positions[vi * 3 + 1] = p[1];
      positions[vi * 3 + 2] = p[2];
      normals[vi * 3] = n[0];
      normals[vi * 3 + 1] = n[1];
      normals[vi * 3 + 2] = n[2];
      uvs[vi * 2] = ux;
      uvs[vi * 2 + 1] = vz;
      colors[vi * 4] = c[0];
      colors[vi * 4 + 1] = c[1];
      colors[vi * 4 + 2] = c[2];
      colors[vi * 4 + 3] = 1;
    }
  }

  let k = 0;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * vxCount + ix;
      const b = a + 1;
      const d = a + vxCount;
      const e = d + 1;
      // CCW seen from +Y up!
      indices[k++] = a;
      indices[k++] = d;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = e;
    }
  }

  return new Geometry3D({ positions, normals, uvs, colors, indices, quantizeNormals: false });
}

export interface HorizonSkirtCullEntry {
  mesh: Mesh3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function createEndlessHorizonSkirt(
  worldSize: number,
  waterMaterial: BaseMaterial3D
): {
  group: Container3D;
  oceanMeshes: Mesh3D[];
  cullEntries: HorizonSkirtCullEntry[];
  dispose: () => void;
} {
  const group = new Container3D({ label: 'HDOS_HorizonSkirt' });
  const oceanMeshes: Mesh3D[] = [];
  const cullEntries: HorizonSkirtCullEntry[] = [];

  const pad = 340;
  const oceanY = -0.18;
  const strips: [number, number, number, number][] = [
    [-pad, worldSize, worldSize + pad * 2, pad],
    [-pad, 0, pad, worldSize],
    [worldSize, 0, pad, worldSize],
    [-pad, -pad, worldSize + pad * 2, pad],
  ];

  const oceanLin = hexToLinearTuple('#1E5E96');
  for (let i = 0; i < strips.length; i++) {
    const [sx, sz, sw, sd] = strips[i];
    const geo = buildSubdividedXZGrid(sw, sd, 8, 8, (lx, lz, outP, outN, outC) => {
      outP[0] = lx;
      outP[1] = 0;
      outP[2] = lz;
      // normal.x = 0 -> deep open ocean (no shoreline foam!)
      outN[0] = 0;
      outN[1] = 1;
      outN[2] = 0;
      outC[0] = oceanLin[0];
      outC[1] = oceanLin[1];
      outC[2] = oceanLin[2];
    });
    const m = new Mesh3D({
      label: `HorizonOcean_${i}`,
      geometry: geo,
      material: waterMaterial,
      castShadow: false,
      receiveShadow: false,
    });
    m.position.set(sx + sw * 0.5, oceanY, sz + sd * 0.5);
    group.addChild(m);
    oceanMeshes.push(m);
    cullEntries.push({
      mesh: m,
      minX: sx,
      maxX: sx + sw,
      minZ: sz,
      maxZ: sz + sd,
    });
  }

  // Rolling distant northern mountain silhouette ridge along z < 0
  const rockSrgb: [number, number, number] = [0x4b / 255, 0x4a / 255, 0x48 / 255];
  const ridgeGeo = buildSubdividedXZGrid(worldSize + 180, 48, 48, 4, (lx, lz, outP, outN, outC) => {
    const edgeFade = Math.max(0, 1 - Math.abs(lz) / 24);
    const peak = (Math.sin(lx * 0.045) * 3.8 + Math.cos(lx * 0.11) * 2.2 + 4.8) * edgeFade;
    const dPeakDx = (Math.cos(lx * 0.045) * 3.8 * 0.045 - Math.sin(lx * 0.11) * 2.2 * 0.11) * edgeFade;
    const dPeakDz = lz !== 0 ? -(Math.sign(lz) / 24) * (Math.sin(lx * 0.045) * 3.8 + Math.cos(lx * 0.11) * 2.2 + 4.8) : 0;
    const inv = 1 / Math.hypot(-dPeakDx, 1, -dPeakDz);
    outP[0] = lx;
    outP[1] = peak - 0.5;
    outP[2] = lz;
    outN[0] = -dPeakDx * inv;
    outN[1] = inv;
    outN[2] = -dPeakDz * inv;
    const shade = 0.72 + (peak / 11) * 0.45;
    outC[0] = srgbToLinear(Math.min(1, rockSrgb[0] * shade));
    outC[1] = srgbToLinear(Math.min(1, rockSrgb[1] * shade));
    outC[2] = srgbToLinear(Math.min(1, rockSrgb[2] * shade));
  });
  const ridgeMat = new Material3D({
    label: 'HorizonRidgeMat',
    vertexColors: true,
    roughness: 0.95,
    metallic: 0.0,
    fog: true,
  });
  const ridgeMesh = new Mesh3D({
    label: 'HorizonRidge',
    geometry: ridgeGeo,
    material: ridgeMat,
    castShadow: false,
    receiveShadow: false,
  });
  ridgeMesh.position.set(worldSize * 0.5, 0, -24);
  group.addChild(ridgeMesh);
  cullEntries.push({
    mesh: ridgeMesh,
    minX: -90,
    maxX: worldSize + 90,
    minZ: -48,
    maxZ: 0,
  });

  return {
    group,
    oceanMeshes,
    cullEntries,
    dispose() {
      for (const m of oceanMeshes) m.destroy({ geometry: true });
      ridgeMesh.destroy({ geometry: true, material: true });
      group.destroy();
    },
  };
}
