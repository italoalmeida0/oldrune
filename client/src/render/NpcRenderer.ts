// PixiJS 3D (@pixi/3d) Authentic 2007 OSRS / HDOS Rigged & Animated NPC / Monster Renderer
// Auto-instanced BonePit Model3D rigs across all 103 sculpted Blender HDOS .glb NPCs & bosses
// (smooth BEZIER idle/walk/attack/death + 0.14s ClipCrossFader), dynamic sheep_woolly <-> sheep_sheared swap,
// SW-anchored 2x2 center positioning, buoyant swimming ducks w/ animated water ripples, spectral/hovering wights &
// fairies, and curated per-typeId PBR palette differentiation across all 256/256 archetypes!

import { Container3D, FlatMaterial, Geometry3D, Material3D, Mesh3D, Model3D } from '@pixi/3d';
import type { BaseMaterial3D, ShaderBit } from '@pixi/3d';
import {
  AnimId,
  NPC_ARCHETYPES,
  NpcArchetype,
  NpcPublicState,
  Plane,
  TICK_MS,
  WorldMapData,
  getNpcArchetype,
  getNpcArchetypeByIndex,
  getTileHeight,
} from '../../../shared/index.js';
import { AssetLoader, NpcModelAsset } from './AssetLoader.js';
import {
  ClipCrossFader,
  createUnlitMaterial,
  getBlobShadowResources,
  hexToLinearTuple,
  hexToRgbNumber,
} from './materials.js';
import { TickFrameSource, osrsFacingToYaw } from './CharacterRenderer.js';

const MAX_RIGGED_NPCS = 96; // >= server MAX_VISIBLE_NPCS (64) so 100% of visible AOI NPCs stay skeletally animated!
const NPC_CROSSFADE_SEC = 0.14;
const NPC_WALK_GRACE_T = 1.42; // ~250ms grace past tick so walking NPCs never flap walk -> idle under 200-300ms RTT jitter!
const NPC_C0_CONTINUITY_MAX_DIST = 1.25;
const NPC_ERR_DECAY_RATE = 14;
const NPC_MAX_ABSORB_ERR_TILES = 2.4;
const NPC_VIS_DIST_SQ = 34 * 34; // Crisp 34m NPC visibility cull (slashes off-horizon town Main DE calls!)
const NPC_SHADOW_DIST_SQ = 13 * 13; // Tight 13m foreground NPC shadow ring!
const MAX_SHADOW_CASTING_NPCS = 4; // Cap simultaneous sun-shadow-casting rigged NPCs to closest 4 foreground NPCs!
const NPC_FOCUS_KEEP_DIST_SQ = 8 * 8; // Always keep NPCs within 8m of player focus even behind camera!
const NPC_BEHIND_CAM_PAD = 6; // Tight 6m behind-camera frustum bypass pad
const GOLDEN_RATIO = 1.618033988749895;
const SQRT5_FRAC_STEP = 2.23606797749979;

export interface NpcCameraFrustum2DLike {
  camX: number;
  camZ: number;
  fwdX: number;
  fwdZ: number;
  cosHalfFov: number;
  backPad: number;
}

function isNpcInFrustum2D(f: NpcCameraFrustum2DLike, cx: number, cz: number, radius: number): boolean {
  if (f.fwdX * f.fwdX + f.fwdZ * f.fwdZ < 1e-4) return true;
  const dx = cx - f.camX;
  const dz = cz - f.camZ;
  // Tight 6m behind-camera frustum bypass so behind-camera town NPCs never burn wasted DE calls!
  const backR = Math.min(f.backPad, NPC_BEHIND_CAM_PAD);
  if (dx * dx + dz * dz <= backR * backR) return true;
  const dot = dx * f.fwdX + dz * f.fwdZ;
  if (f.cosHalfFov >= 0 && dot < -backR) return false;
  const sinHalfFov = Math.sqrt(Math.max(0, 1 - f.cosHalfFov * f.cosHalfFov));
  const perp = Math.abs(dx * f.fwdZ - dz * f.fwdX);
  return perp * f.cosHalfFov - dot * sinHalfFov <= radius;
}

function npcPhaseUnit(id: number): number {
  const frac = (Math.abs(id) * GOLDEN_RATIO) % 1;
  return frac < 0 ? frac + 1 : frac;
}

function npcAnimSpeed(id: number): number {
  // Deterministic 0.86..1.14x per-entity tempo so herds (cows, sheep, chickens, goblins, guards) NEVER sync!
  const frac = (Math.abs(id) * SQRT5_FRAC_STEP) % 1;
  return 0.86 + (frac < 0 ? frac + 1 : frac) * 0.28;
}

const MAX_VARIANT_MAT_CACHE = 320; // Strictly bounded per-(modelId:typeId) PBR palette cache (> 256 archetypes, zero GPU leaks!)

/** Complete registry of all 103 bespoke sculpted Wave 21 HDOS NPC & Boss GLBs on disk. */
const EXTRA_RIGGED_NPC_MODEL_IDS: readonly string[] = [
  // Bosses & Dragons (12)
  'king_black_dragon',
  'elvarg_dragon',
  'blue_dragon',
  'red_dragon',
  'tztok_jad',
  'general_graardor',
  'giant_mole',
  'obor',
  'bryophyta',
  'tree_spirit',
  'count_draynor',
  'death_reaper',
  // Barrows & Demons (15)
  'barrows_brother',
  'barrows_dharok',
  'barrows_ahrim',
  'barrows_karil',
  'barrows_verac',
  'barrows_torag',
  'barrows_guthan',
  'greater_demon',
  'lesser_demon',
  'black_demon',
  'delrith',
  'tzhaar',
  'abyssal_demon',
  'gargoyle',
  'imp',
  // Giants & Golems (12)
  'hill_giant',
  'moss_giant',
  'ice_giant',
  'cyclops',
  'ogress',
  'ogress_shaman',
  'minotaur',
  'hellhound',
  'golem_stone',
  'golem_chaos',
  'ancient_guardian',
  'earth_warrior',
  // Undead & Bugs (13)
  'skeleton',
  'zombie',
  'ghost',
  'restless_ghost',
  'shade',
  'ankou',
  'giant_spider',
  'deadly_red_spider',
  'scorpion',
  'king_scorpion',
  'flesh_crawler',
  'catablepon',
  'giant_rat',
  // Wildlife & Goblins (17)
  'cow',
  'chicken',
  'sheep_woolly',
  'sheep_sheared',
  'duck',
  'frog',
  'giant_frog',
  'seagull',
  'bear',
  'grizzly_bear',
  'wolf',
  'stray_dog',
  'unicorn',
  'goblin',
  'goblin_lvl5',
  'goblin_general',
  'hobgoblin',
  // Humanoids A (16)
  'guard',
  'white_knight',
  'black_knight',
  'al_kharid_warrior',
  'barbarian',
  'ice_warrior',
  'highwayman',
  'pirate',
  'pirate_captain',
  'vannaka',
  'duke',
  'king_roald',
  'prince_ali',
  'wise_old_man',
  'dwarf',
  'leprechaun',
  // Humanoids B (18)
  'man',
  'woman',
  'shopkeeper',
  'banker',
  'ge_clerk',
  'cook',
  'guide',
  'monk',
  'monk_of_zamorak',
  'druid',
  'chaos_druid',
  'dark_wizard',
  'wizard_blue',
  'archmage',
  'witch',
  'farmer',
  'sailor',
  'fairy',
];

function isSwimmingDuckNpc(typeId: string, modelId: string): boolean {
  return modelId === 'duck' || typeId.includes('duck');
}

function isBarrowsBrotherModel(modelId: string): boolean {
  return (
    modelId === 'barrows_brother' ||
    modelId === 'barrows_dharok' ||
    modelId === 'barrows_ahrim' ||
    modelId === 'barrows_karil' ||
    modelId === 'barrows_verac' ||
    modelId === 'barrows_torag' ||
    modelId === 'barrows_guthan'
  );
}

/** Native-floating GLBs already sculpted above Y=0 (+0.12..+0.18m) so smooth bobbing never clips underground. */
function isNativeHoveringNpc(typeId: string, modelId: string): boolean {
  return (
    modelId === 'ghost' ||
    modelId === 'restless_ghost' ||
    modelId === 'shade' ||
    modelId === 'death_reaper' ||
    modelId === 'fairy' ||
    typeId === 'ghost' ||
    typeId === 'restless_ghost' ||
    typeId === 'shade' ||
    typeId === 'death_reaper'
  );
}

interface DuckRippleResources {
  geometry: Geometry3D;
  material: FlatMaterial;
}

/**
 * Shared lightweight concentric water-ripple ring for swimming ducks (1 shared Geometry3D + 1 shared unlit FlatMaterial!).
 * Smooth alpha taper to 0 at inner & outer radii produces delicate water wakes with zero hard polygon edges.
 */
function buildDuckRippleResources(): DuckRippleResources {
  const segs = 20;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  // Pale sky-tinted foam white in linear RGB (#DFF6FF)
  const rr = 0.74;
  const rg = 0.92;
  const rb = 1.0;

  const addRingBand = (rInner: number, rMid: number, rOuter: number, peakAlpha: number) => {
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const u = i / segs;

      // Inner edge (alpha 0), center ridge (peakAlpha), outer edge (alpha 0)
      pos.push(c * rInner, 0, s * rInner, c * rMid, 0, s * rMid, c * rOuter, 0, s * rOuter);
      norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      uv.push(u, 0, u, 0.5, u, 1);
      col.push(rr, rg, rb, 0.0, rr, rg, rb, peakAlpha, rr, rg, rb, 0.0);
    }
    for (let i = 0; i < segs; i++) {
      const a = vBase + i * 3;
      const b = vBase + (i + 1) * 3;
      // Inner half-band (a+0..a+1)
      idx.push(a, b, b + 1, a, b + 1, a + 1);
      // Outer half-band (a+1..a+2)
      idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    }
    vBase += (segs + 1) * 3;
  };

  // Primary buoyant wake ring hugging duck hull + subtle secondary spreading ripple
  addRingBand(0.22, 0.285, 0.35, 0.64);
  addRingBand(0.36, 0.42, 0.48, 0.3);

  const geometry = new Geometry3D({
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    colors: new Float32Array(col),
    indices: new Uint16Array(idx),
  });
  const material = createUnlitMaterial({
    label: 'NPC_DuckWaterRippleMat',
    baseColor: 0xffffff,
    vertexColors: true,
    doubleSided: true,
    alphaMode: 'blend',
    alpha: 0.72,
    fog: true,
  });
  material.state.depthMask = false;
  return { geometry, material };
}

function isTranslucentNpc(typeId: string, modelId: string): boolean {
  if (
    modelId === 'ghost' ||
    modelId === 'restless_ghost' ||
    modelId === 'shade' ||
    modelId === 'ankou' ||
    isBarrowsBrotherModel(modelId)
  ) {
    return true;
  }
  const v = getBossVariantVisual(typeId);
  return v.alpha !== undefined && v.alpha < 1;
}

function getNpcBlobShadowScale(modelId: string, size: 1 | 2, scale = 1.0): number {
  const sc = Math.max(0.45, Math.min(1.5, scale));
  if (modelId === 'king_black_dragon') return 2.75;
  if (modelId === 'tztok_jad') return 2.65;
  if (modelId === 'elvarg_dragon' || modelId === 'red_dragon' || modelId === 'blue_dragon') return 2.35;
  if (
    modelId === 'giant_mole' ||
    modelId === 'general_graardor' ||
    modelId === 'black_demon' ||
    modelId === 'delrith' ||
    modelId === 'obor' ||
    modelId === 'bryophyta' ||
    modelId === 'tree_spirit'
  ) {
    return 2.08;
  }
  if (
    modelId === 'greater_demon' ||
    modelId === 'lesser_demon' ||
    modelId === 'moss_giant' ||
    modelId === 'hill_giant' ||
    modelId === 'ice_giant' ||
    modelId === 'ogress' ||
    modelId === 'ogress_shaman' ||
    modelId === 'cyclops' ||
    modelId === 'ancient_guardian' ||
    modelId === 'golem_chaos'
  ) {
    return 1.9 * (sc < 0.9 ? sc : 1);
  }
  if (
    size === 2 ||
    modelId === 'bear' ||
    modelId === 'grizzly_bear' ||
    modelId === 'unicorn' ||
    modelId === 'catablepon' ||
    modelId === 'gargoyle' ||
    modelId === 'golem_stone' ||
    modelId === 'tzhaar' ||
    modelId === 'deadly_red_spider' ||
    modelId === 'king_scorpion'
  ) {
    return 1.65 * (sc !== 1 ? Math.min(1.25, sc) : 1);
  }
  if (
    modelId === 'minotaur' ||
    modelId === 'wolf' ||
    modelId === 'flesh_crawler' ||
    modelId === 'hellhound' ||
    modelId === 'abyssal_demon' ||
    modelId === 'goblin_general' ||
    modelId === 'hobgoblin'
  ) {
    return 1.18 * sc;
  }
  if (
    isBarrowsBrotherModel(modelId) ||
    modelId === 'death_reaper' ||
    modelId === 'vannaka' ||
    modelId === 'king_roald' ||
    modelId === 'pirate_captain'
  ) {
    return 0.98 * sc;
  }
  if (modelId === 'giant_spider') return 0.95 * sc;
  if (modelId === 'sheep_woolly' || modelId === 'sheep_sheared' || modelId === 'scorpion' || modelId === 'stray_dog') {
    return 0.76 * sc;
  }
  if (modelId === 'dwarf') return 0.74 * sc;
  if (modelId === 'giant_rat' || modelId === 'leprechaun') return 0.58 * sc;
  if (
    modelId === 'chicken' ||
    modelId === 'imp' ||
    modelId === 'duck' ||
    modelId === 'frog' ||
    modelId === 'seagull' ||
    modelId === 'rat'
  ) {
    return 0.48 * sc;
  }
  return 0.85 * sc;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function isNpcAttackAnim(animId: AnimId): boolean {
  return (
    animId === 'attack_slash' ||
    animId === 'attack_stab' ||
    animId === 'attack_crush' ||
    animId === 'attack_bow' ||
    animId === 'attack_magic' ||
    (animId as string) === 'spec_attack'
  );
}

function mapServerAnimToNpcClip(animId: AnimId, isMoving: boolean, dead: boolean): 'idle' | 'walk' | 'attack' | 'death' {
  if (dead || animId === 'death') return 'death';
  if (isNpcAttackAnim(animId)) return 'attack';
  if (isMoving || animId === 'walk' || animId === 'run') return 'walk';
  return 'idle';
}

const COLOSSAL_BOSS_MODELS = new Set<string>([
  'tztok_jad',
  'general_graardor',
  'king_black_dragon',
  'elvarg_dragon',
  'blue_dragon',
  'red_dragon',
  'giant_mole',
  'greater_demon',
  'black_demon',
  'delrith',
  'obor',
  'bryophyta',
  'tree_spirit',
  'moss_giant',
  'hill_giant',
  'ice_giant',
  'ancient_guardian',
]);

interface BossVariantVisual {
  scaleMult: number;
  /** Bold medieval cloth/garment target hex applied ONLY to non-skin cloth pixels via `osrsNpcClothPaletteBit`! */
  tintHex?: string;
  /** Optional subtle tint for secondary metallic/armor trim materials (e.g. Wartface vs Bentnoze, Sir Prysin). */
  metalTintHex?: string;
  /** Optional emissive glow tint for runic/spectral accents on non-emissive surfaces (e.g. Barrows wight aura). */
  emissiveHex?: string;
  emissiveIntensity?: number;
  /** Optional rune emissive override ONLY for emissive/rune materials (e.g. flawed_golem vs mind_golem vs body_golem). */
  runeEmissiveHex?: string;
  /** Cloth-recolor blend strength (default 0.90) */
  clothMix?: number;
  /** Luminosity lift multiplier for dark base garments (e.g. 1.48 for witch dark robes) */
  clothLift?: number;
  alpha?: number;
}

/**
 * Dual-backend (WGSL + GLSL ES 3.0) Skin-Safe NPC Cloth Palette ShaderBit!
 * Attached ONLY to shared-group NPC override materials (1 shared ShaderBit -> 1 shader variant, zero BonePit break!):
 * - Unconditionally protects ALL human skin tones (#BA7C52..#F2D4C4, witch #D6C4A8, rosy cheeks/lips),
 *   bright sclera/white linen, and dark outlines/pupils from ANY tint leak!
 * - Mode-selects primary cloth channels per shared archetype group so vests/dresses/tunics/robes shift into
 *   unmistakable medieval OSRS palettes while faces, hands, hair, aprons, and boots remain 100% natural!
 *   - `clothParams.x`: 0=general skin-safe cloth, 1=green vest/tunic, 2=burgundy dress, 3=blue/indigo tunic/robe, 4=dark violet witch robe
 *   - `clothParams.y`: luminosity lift factor (0.95..1.50)
 */
const osrsNpcClothPaletteBit: ShaderBit = {
  name: 'osrsNpcClothPalette',
  bindings: {
    material: {
      clothColor: 'vec4<f32>',
      clothParams: 'vec4<f32>',
    },
  },
  gpu: {
    fragment: {
      material: /* wgsl */ `{
  let mixAmt = clamp(material.clothColor.a, 0.0, 1.0);
  if (mixAmt > 0.001) {
    let srgb = pow(max(albedo, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));
    let luma = dot(srgb, vec3<f32>(0.299, 0.587, 0.114));
    let mx = max(srgb.r, max(srgb.g, srgb.b));
    let mn = min(srgb.r, min(srgb.g, srgb.b));
    let sat = mx - mn;
    let gr = srgb.g / max(srgb.r, 0.001);
    let br = srgb.b / max(srgb.r, 0.001);

    let warmSkin = (srgb.r > srgb.g) && (srgb.g > srgb.b) && (srgb.r > 0.44) &&
      (gr > 0.52) && (gr < 0.96) && (br > 0.32) && (br < 0.89) && (sat > 0.06) && (sat < 0.50);
    let rosySkin = (srgb.r > srgb.g) && (srgb.r > srgb.b) && (srgb.r > 0.36) &&
      (gr > 0.42) && (gr < 0.74) && (br > 0.36) && (br < 0.70) && (abs(srgb.g - srgb.b) < 0.16);
    let neutralBright = (sat < 0.075) && (luma > 0.58);
    let veryDark = luma < 0.085;
    let protectedPx = warmSkin || rosySkin || neutralBright || veryDark;

    if (!protectedPx) {
      let mode = material.clothParams.x;
      var clothMask = 1.0;
      if (mode > 0.5 && mode < 1.5) {
        // Mode 1: green vest/tunic/trim (shopkeeper, farmer, guide, druid)
        clothMask = smoothstep(0.015, 0.06, srgb.g - max(srgb.r, srgb.b));
      } else if (mode >= 1.5 && mode < 2.5) {
        // Mode 2: burgundy/crimson dress & bodice (woman)
        let redLead = srgb.r - max(srgb.g * 1.28, srgb.b * 1.18);
        clothMask = smoothstep(0.015, 0.08, redLead) * (1.0 - smoothstep(0.32, 0.42, srgb.g));
      } else if (mode >= 2.5 && mode < 3.5) {
        // Mode 3: blue/indigo tunic, robes, hat & sailor stripes (man, wizard_blue, archmage, sailor)
        let blueLead = srgb.b - max(srgb.r * 1.04, srgb.g * 0.94);
        let indigoLead = (srgb.b - srgb.g * 1.12) * step(srgb.r, 0.46) * step(0.15, srgb.b);
        clothMask = max(smoothstep(0.015, 0.07, blueLead), smoothstep(0.015, 0.07, indigoLead));
      } else if (mode >= 3.5) {
        // Mode 4: dark violet/plum witch dress, shawl, waist sash & hatband (witch — 100% skin-safe!)
        let isDarkViolet = step(srgb.r, 0.64) * step(srgb.g, 0.36) *
          smoothstep(0.0, 0.035, (srgb.b - srgb.g) + 0.018);
        clothMask = isDarkViolet;
      }
      let w = clamp(clothMask * mixAmt, 0.0, 1.0);
      if (w > 0.001) {
        let lift = max(0.5, material.clothParams.y);
        let fold = clamp((luma / 0.34) * lift, 0.32, 1.38);
        let remapped = material.clothColor.rgb * pow(fold, 2.2);
        albedo = mix(albedo, remapped, w);
        fresnelF0 = mix(vec3<f32>(0.04), albedo, metallic);
      }
    }
  }
}`,
    },
  },
  gl: {
    fragment: {
      material: /* glsl */ `{
  float mixAmt = clamp(material.clothColor.a, 0.0, 1.0);
  if (mixAmt > 0.001) {
    vec3 srgb = pow(max(albedo, vec3(0.0)), vec3(1.0 / 2.2));
    float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
    float mx = max(srgb.r, max(srgb.g, srgb.b));
    float mn = min(srgb.r, min(srgb.g, srgb.b));
    float sat = mx - mn;
    float gr = srgb.g / max(srgb.r, 0.001);
    float br = srgb.b / max(srgb.r, 0.001);

    bool warmSkin = (srgb.r > srgb.g) && (srgb.g > srgb.b) && (srgb.r > 0.44) &&
      (gr > 0.52) && (gr < 0.96) && (br > 0.32) && (br < 0.89) && (sat > 0.06) && (sat < 0.50);
    bool rosySkin = (srgb.r > srgb.g) && (srgb.r > srgb.b) && (srgb.r > 0.36) &&
      (gr > 0.42) && (gr < 0.74) && (br > 0.36) && (br < 0.70) && (abs(srgb.g - srgb.b) < 0.16);
    bool neutralBright = (sat < 0.075) && (luma > 0.58);
    bool veryDark = luma < 0.085;
    bool protectedPx = warmSkin || rosySkin || neutralBright || veryDark;

    if (!protectedPx) {
      float mode = material.clothParams.x;
      float clothMask = 1.0;
      if (mode > 0.5 && mode < 1.5) {
        clothMask = smoothstep(0.015, 0.06, srgb.g - max(srgb.r, srgb.b));
      } else if (mode >= 1.5 && mode < 2.5) {
        float redLead = srgb.r - max(srgb.g * 1.28, srgb.b * 1.18);
        clothMask = smoothstep(0.015, 0.08, redLead) * (1.0 - smoothstep(0.32, 0.42, srgb.g));
      } else if (mode >= 2.5 && mode < 3.5) {
        float blueLead = srgb.b - max(srgb.r * 1.04, srgb.g * 0.94);
        float indigoLead = (srgb.b - srgb.g * 1.12) * step(srgb.r, 0.46) * step(0.15, srgb.b);
        clothMask = max(smoothstep(0.015, 0.07, blueLead), smoothstep(0.015, 0.07, indigoLead));
      } else if (mode >= 3.5) {
        float isDarkViolet = step(srgb.r, 0.64) * step(srgb.g, 0.36) *
          smoothstep(0.0, 0.035, (srgb.b - srgb.g) + 0.018);
        clothMask = isDarkViolet;
      }
      float w = clamp(clothMask * mixAmt, 0.0, 1.0);
      if (w > 0.001) {
        float lift = max(0.5, material.clothParams.y);
        float fold = clamp((luma / 0.34) * lift, 0.32, 1.38);
        vec3 remapped = material.clothColor.rgb * pow(fold, 2.2);
        albedo = mix(albedo, remapped, w);
        fresnelF0 = mix(vec3(0.04), albedo, metallic);
      }
    }
  }
}`,
    },
  },
};

function getClothChannelModeForModel(modelId: string): number {
  const base = modelId.split(':')[0];
  if (base === 'shopkeeper' || base === 'farmer' || base === 'guide' || base === 'druid') return 1.0;
  if (base === 'woman') return 2.0;
  if (base === 'man' || base === 'wizard_blue' || base === 'archmage' || base === 'sailor') return 3.0;
  if (base === 'witch') return 4.0;
  return 0.0;
}

/**
 * Curated per-typeId PBR cloth palette overrides differentiating EVERY archetype inside the 34 shared modelId groups!
 * Because `osrsNpcClothPaletteBit` masks out skin, sclera, hair, and dark outlines in fragment shader space,
 * we can assign bold, rich, unmistakable medieval OSRS garment hues with ZERO skin/face tint leak!
 */
const NPC_PALETTE_OVERRIDES: Readonly<Record<string, Omit<BossVariantVisual, 'scaleMult'>>> = {
  // 6 Spectral Barrows Brothers: native bespoke GLB geometry/colors + translucent wight aura on non-glow parts!
  dharok: { alpha: 0.82, emissiveHex: '#284C3A', emissiveIntensity: 0.16 },
  ahrim: { alpha: 0.78, emissiveHex: '#3A2866', emissiveIntensity: 0.22 },
  karil: { alpha: 0.8, emissiveHex: '#244A34', emissiveIntensity: 0.16 },
  verac: { alpha: 0.8, emissiveHex: '#28524A', emissiveIntensity: 0.18 },
  torag: { alpha: 0.82, emissiveHex: '#243C4A', emissiveIntensity: 0.16 },
  guthan: { alpha: 0.8, emissiveHex: '#20523E', emissiveIntensity: 0.18 },

  // Goblin Village Generals — iconic Green vs Orange/Brown armor rivalry!
  general_wartface: { tintHex: '#2FA64C', metalTintHex: '#A8E2B4', clothMix: 0.65 },
  general_bentnoze: { tintHex: '#D87228', metalTintHex: '#F0BC90', clothMix: 0.65 },

  // Camdozaal Runic Stone Golems — distinct rune core & mineral hue
  flawed_golem: { tintHex: '#B69A7E', runeEmissiveHex: '#E0A854', clothMix: 0.52 },
  mind_golem: { tintHex: '#6E8AC4', runeEmissiveHex: '#7A9CFF', clothMix: 0.55 },
  body_golem: { tintHex: '#9278B8', runeEmissiveHex: '#5EE8FF', clothMix: 0.55 },

  // Witches (3) — bold robe colorways + 100.0% UNTOUCHED natural warm human skin!
  shop_aggie: { tintHex: '#6E2E96', clothMix: 0.92, clothLift: 1.48 }, // Royal plum-violet robes
  shop_betty: { tintHex: '#9E1E34', clothMix: 0.94, clothLift: 1.5 }, // Deep crimson-wine robes + normal warm skin!
  hetty: { tintHex: '#1F723E', clothMix: 0.94, clothLift: 1.5 }, // Dark forest-emerald robes + normal warm skin!

  // Pairs (13 shared 2-archetype groups — crisp visual contrast)
  dairy_cow: { tintHex: '#D8B478', clothMix: 0.42 },
  wormbrain: { tintHex: '#5E8A44', clothMix: 0.45 },
  rat: { tintHex: '#A88A72', clothMix: 0.45 },
  spider: { tintHex: '#7A6860', clothMix: 0.42 },
  minotaur_lvl27: { tintHex: '#B64638', metalTintHex: '#E6C2B4', clothMix: 0.5 },
  skeleton_warlock: { tintHex: '#7A9AD6', emissiveHex: '#26426C', emissiveIntensity: 0.14, clothMix: 0.45 },
  count_check: { tintHex: '#3A589C', clothMix: 0.78 },
  guildmaster: { tintHex: '#B87A24', clothMix: 0.75 },
  hassan: { tintHex: '#C49238', clothMix: 0.78 },
  combat_instructor: { tintHex: '#4E6A8E', metalTintHex: '#D8E4F2', clothMix: 0.7 },
  arsen: { tintHex: '#784836', clothMix: 0.72 },
  captain_tock: { tintHex: '#244A8E', metalTintHex: '#DCE6F6', clothMix: 0.85 },
  account_guide: { tintHex: '#2C5896', clothMix: 0.8 },

  // Al Kharid Warriors (3)
  shop_shantay: { tintHex: '#C48A34', clothMix: 0.84 },
  osman: { tintHex: '#5A3278', clothMix: 0.84 },

  // Barbarians (3)
  peksa: { tintHex: '#A6542C', clothMix: 0.7 },
  checkal: { tintHex: '#3E5E7C', clothMix: 0.7 },

  // White Knights (4)
  sir_prysin: { tintHex: '#2D62B4', metalTintHex: '#DDE8F8', clothMix: 0.82 },
  sir_amik_varze: { tintHex: '#C89B2E', metalTintHex: '#FFF6DC', clothMix: 0.84 },
  kamfreena: { tintHex: '#247E62', metalTintHex: '#E2F0EC', clothMix: 0.82 },

  // Druids (4 — green botanical trim selector, ivory robe stays pure!)
  sanfew: { tintHex: '#1D8A96', clothMix: 0.92 },
  jatix: { tintHex: '#B88824', clothMix: 0.92 },
  shop_apothecary: { tintHex: '#7A42B2', clothMix: 0.92 },

  // Cooks (4)
  master_chef: { tintHex: '#C4862C', clothMix: 0.75 },
  head_chef: { tintHex: '#2C56A0', clothMix: 0.78 },
  gnocci: { tintHex: '#2D8448', clothMix: 0.78 },

  // Blue Wizards (5 — vivid robe/hat blue selector!)
  magic_instructor: { tintHex: '#2C78D4', clothMix: 0.92, clothLift: 1.06 },
  shop_zaff: { tintHex: '#3A7C9E', clothMix: 0.92, clothLift: 1.06 },
  shop_aubury: { tintHex: '#168694', clothMix: 0.94, clothLift: 1.08 },
  wizard_traiborn: { tintHex: '#6E34BA', clothMix: 0.94, clothLift: 1.12 },

  // Dark Wizards (5)
  dark_wizard_lvl20: { tintHex: '#9C1C34', clothMix: 0.78, clothLift: 1.25 },
  melzar_the_mad: { tintHex: '#6E32A8', clothMix: 0.82, clothLift: 1.28 },
  ithoi_the_navigator: { tintHex: '#22647C', clothMix: 0.8, clothLift: 1.22 },
  ithoi: { tintHex: '#22647C', clothMix: 0.8, clothLift: 1.22 },

  // Highwaymen / Bandits (5)
  mugger: { tintHex: '#784830', clothMix: 0.75, clothLift: 1.15 },
  noterazzo: { tintHex: '#943428', clothMix: 0.78, clothLift: 1.18 },
  straven: { tintHex: '#344878', clothMix: 0.78, clothLift: 1.18 },
  marley: { tintHex: '#3A623C', clothMix: 0.78, clothLift: 1.18 },

  // Archmages (6 — vivid robe/hat blue-indigo selector!)
  wizard_mizgog: { tintHex: '#6836B4', clothMix: 0.92, clothLift: 1.18 },
  lundail: { tintHex: '#B66C24', clothMix: 0.92, clothLift: 1.18 },
  mikasi_magic_tutor: { tintHex: '#1A88A8', clothMix: 0.92, clothLift: 1.18 },
  magic_tutor: { tintHex: '#2494B4', clothMix: 0.92, clothLift: 1.18 },
  makeover_mage: { tintHex: '#C83496', clothMix: 0.94, clothLift: 1.22 },

  // Farmers & Gardeners (6 — green tunic selector!)
  fred_the_farmer: { tintHex: '#B87C2A', clothMix: 0.92 },
  gardener: { tintHex: '#268C44', clothMix: 0.92 },
  luthas: { tintHex: '#C68E22', clothMix: 0.92 },
  wyson_the_gardener: { tintHex: '#1E7A5C', clothMix: 0.92 },
  martin_master_gardener: { tintHex: '#6C8E26', clothMix: 0.92 },

  // Guides & Scholars (6 — olive tunic selector!)
  survival_expert: { tintHex: '#2A7C3E', clothMix: 0.92 },
  quest_guide: { tintHex: '#265EB8', clothMix: 0.94 },
  professor_oddenstein: { tintHex: '#5E6884', clothMix: 0.92 },
  reldo: { tintHex: '#9A383E', clothMix: 0.94 },
  curator_haig_halen: { tintHex: '#7A4A94', clothMix: 0.92 },

  // Sailors (7 — navy stripe/cap selector!)
  customs_officer: { tintHex: '#204C9C', clothMix: 0.9, clothLift: 1.15 },
  captain_ned: { tintHex: '#9C4E26', clothMix: 0.92, clothLift: 1.18 },
  ned: { tintHex: '#9C542C', clothMix: 0.92, clothLift: 1.18 },
  colin: { tintHex: '#1C7C78', clothMix: 0.92, clothLift: 1.18 },
  veos: { tintHex: '#5E368E', clothMix: 0.92, clothLift: 1.18 },
  barfy_bill: { tintHex: '#3A743C', clothMix: 0.92, clothLift: 1.18 },

  // Monks & Priests (7)
  brother_brace: { tintHex: '#8E6A42', clothMix: 0.65 },
  father_aereck: { tintHex: '#325EA2', clothMix: 0.85, clothLift: 1.05 }, // Saradomin blue priest robes!
  father_urhney: { tintHex: '#5A6058', clothMix: 0.72 },
  father_lawrence: { tintHex: '#8A3A3A', clothMix: 0.78 },
  brother_jered: { tintHex: '#3A6E48', clothMix: 0.78 },
  abbot_langley: { tintHex: '#A6883C', clothMix: 0.76 },

  // Dwarves (7)
  mining_instructor: { tintHex: '#A66C2C', clothMix: 0.65 },
  doric: { tintHex: '#42628C', clothMix: 0.72 },
  nurmof: { tintHex: '#B45E2A', clothMix: 0.72 },
  drogo: { tintHex: '#545E6C', clothMix: 0.68 },
  thurgo: { tintHex: '#A62C32', clothMix: 0.78 }, // Iconic Redberry-Pie crimson Thurgo!
  burntof: { tintHex: '#7C5A34', clothMix: 0.68 },

  // Citizens — Men (8 — vivid blue tunic selector! man = classic royal blue!)
  hans: { tintHex: '#B8282E', clothMix: 0.95, clothLift: 0.98 }, // Iconic crimson-red Hans tunic!
  romeo: { tintHex: '#1E826E', clothMix: 0.95, clothLift: 0.98 }, // Vibrant emerald-teal Romeo doublet!
  dr_harlow: { tintHex: '#B4762C', clothMix: 0.94, clothLift: 0.98 }, // Weathered tavern ochre!
  charlie_the_tramp: { tintHex: '#686E58', clothMix: 0.92, clothLift: 0.92 }, // Muted olive-grey!
  morgan: { tintHex: '#643A7E', clothMix: 0.94, clothLift: 0.98 }, // Vampire-hunter twilight plum!
  jonny_the_beard: { tintHex: '#8A4A2E', clothMix: 0.94, clothLift: 0.98 }, // Russet alehouse tunic!
  hairdresser: { tintHex: '#9248B8', clothMix: 0.95, clothLift: 1.02 }, // Stylish Falador lavender!

  // Guards & Knights-in-Training (8)
  border_guard: { tintHex: '#C28A28', clothMix: 0.8 },
  captain_rovin: { tintHex: '#2856A8', metalTintHex: '#E2ECFA', clothMix: 0.84 },
  guard_joe: { tintHex: '#7C623E', clothMix: 0.75 },
  squire: { tintHex: '#3A74B8', metalTintHex: '#F4F8FF', clothMix: 0.78 },
  harlan_melee_tutor: { tintHex: '#A82630', clothMix: 0.82 },
  melee_tutor: { tintHex: '#A82A34', clothMix: 0.82 },
  warrior_adventurer: { tintHex: '#2E7648', clothMix: 0.82 },

  // Citizens — Women (20 — vivid burgundy dress selector! woman = classic burgundy!)
  shop_thessalia: { tintHex: '#248A4C', clothMix: 0.95, clothLift: 1.02 }, // Vibrant emerald dress!
  shop_falador_armour: { tintHex: '#2458A8', clothMix: 0.95, clothLift: 1.02 }, // Royal sapphire-navy dress!
  juliet: { tintHex: '#8E62C8', clothMix: 0.95, clothLift: 1.06 }, // Romantic lavender-violet dress!
  lady_keli: { tintHex: '#4E1E2E', clothMix: 0.92, clothLift: 0.9 }, // Dark crimson-charcoal!
  gypsy_aris: { tintHex: '#C42E8C', clothMix: 0.95, clothLift: 1.06 }, // Vibrant magenta fortune-teller!
  gertrude: { tintHex: '#7C3E6E', clothMix: 0.94, clothLift: 1.0 }, // Warm plum!
  veronica: { tintHex: '#3474BA', clothMix: 0.95, clothLift: 1.02 }, // Sky-blue gown!
  oracle: { tintHex: '#5E44A8', clothMix: 0.94, clothLift: 1.02 }, // Mystic indigo!
  shop_olivia: { tintHex: '#388E3C', clothMix: 0.95, clothLift: 1.02 }, // Draynor seed-green!
  valaine: { tintHex: '#B88424', clothMix: 0.95, clothLift: 1.04 }, // Champions' Guild gold!
  shop_rising_sun: { tintHex: '#C46828', clothMix: 0.95, clothLift: 1.02 }, // Tavern warm amber!
  ranael: { tintHex: '#B46438', clothMix: 0.94, clothLift: 1.02 }, // Al Kharid terracotta!
  shop_ranael: { tintHex: '#B46438', clothMix: 0.94, clothLift: 1.02 },
  katrine: { tintHex: '#3A425C', clothMix: 0.94, clothLift: 0.95 }, // Black Arm Gang charcoal-slate!
  abigale: { tintHex: '#2C7A8E', clothMix: 0.94, clothLift: 1.02 }, // Coastal teal!
  willow: { tintHex: '#288C68', clothMix: 0.95, clothLift: 1.02 }, // Draynor willow-mint!
  nemarti_ranged_tutor: { tintHex: '#227238', clothMix: 0.95, clothLift: 1.0 }, // Archer forest-green!
  ranged_tutor: { tintHex: '#267A3C', clothMix: 0.95, clothLift: 1.0 },
  millie_miller: { tintHex: '#A68854', clothMix: 0.92, clothLift: 1.04 }, // Warm wheat-cream!

  // Shopkeepers (47 — vivid green-vest selector! Skins, white shirts, aprons & hair stay 100% untouched!)
  shop_bob: { tintHex: '#B8262E', clothMix: 0.95, clothLift: 0.98 }, // Rich crimson vest!
  shop_horvik: { tintHex: '#3B6490', clothMix: 0.95, clothLift: 0.98 }, // Steel-slate blue vest!
  shop_lowe: { tintHex: '#1F7E42', clothMix: 0.94, clothLift: 0.98 }, // Emerald forest vest!
  shop_lumbridge_general: { tintHex: '#B8782C', clothMix: 0.95, clothLift: 0.98 }, // Warm saddle-ochre vest!
  shop_port_sarim_fishing: { tintHex: '#20487E', clothMix: 0.95, clothLift: 0.98 }, // Deep navy vest!
  shop_zeke: { tintHex: '#C69226', clothMix: 0.95, clothLift: 1.02 }, // Desert gold vest!
  diango: { tintHex: '#D02C34', clothMix: 0.96, clothLift: 1.02 }, // Bright festive scarlet!
  shop_diango: { tintHex: '#D02C34', clothMix: 0.96, clothLift: 1.02 },
  baraek: { tintHex: '#9C5C28', clothMix: 0.95, clothLift: 0.98 }, // Fur-trader amber-brown!
  oziach: { tintHex: '#3A467A', clothMix: 0.95, clothLift: 0.96 }, // Dark iron-indigo!
  ellis_tanner: { tintHex: '#A66A36', clothMix: 0.94, clothLift: 0.98 },
  shop_silk_trader: { tintHex: '#2A62B8', clothMix: 0.95, clothLift: 1.0 },
  shop_gem_trader: { tintHex: '#7A38AC', clothMix: 0.95, clothLift: 1.0 },
  shop_varrock_swords: { tintHex: '#445C7E', clothMix: 0.94, clothLift: 0.98 },
  shop_varrock_general: { tintHex: '#9E6E30', clothMix: 0.94, clothLift: 0.98 },
  shop_bartender: { tintHex: '#A6283C', clothMix: 0.95, clothLift: 0.98 },
  shop_rimmington_general: { tintHex: '#647C34', clothMix: 0.94, clothLift: 0.98 },
  shop_brian: { tintHex: '#8E3828', clothMix: 0.95, clothLift: 0.98 },
  shop_sheared_ram: { tintHex: '#B8964A', clothMix: 0.94, clothLift: 1.02 },
  fortunato: { tintHex: '#8C327E', clothMix: 0.95, clothLift: 1.0 },
  shop_fortunato: { tintHex: '#8C327E', clothMix: 0.95, clothLift: 1.0 },
  shop_jolly_boar: { tintHex: '#A84A2C', clothMix: 0.94, clothLift: 0.98 },
  shop_dancing_donkey: { tintHex: '#8E5834', clothMix: 0.94, clothLift: 0.98 },
  sawmill_operator: { tintHex: '#966A30', clothMix: 0.94, clothLift: 0.98 },
  scavvo: { tintHex: '#247E68', clothMix: 0.95, clothLift: 0.98 },
  shop_falador_general: { tintHex: '#3472B8', clothMix: 0.95, clothLift: 1.0 },
  wayne: { tintHex: '#485E84', clothMix: 0.94, clothLift: 0.98 },
  flynn: { tintHex: '#644888', clothMix: 0.94, clothLift: 0.98 },
  herquin: { tintHex: '#7E3CA4', clothMix: 0.95, clothLift: 1.0 },
  shop_edgeville_general: { tintHex: '#5A605C', clothMix: 0.92, clothLift: 0.96 },
  wydin: { tintHex: '#B48828', clothMix: 0.95, clothLift: 1.0 },
  grum: { tintHex: '#C29422', clothMix: 0.95, clothLift: 1.02 },
  brian_archery: { tintHex: '#227446', clothMix: 0.94, clothLift: 0.98 },
  rommik: { tintHex: '#8A623C', clothMix: 0.94, clothLift: 0.98 },
  shop_rusty_anchor: { tintHex: '#9C3238', clothMix: 0.95, clothLift: 0.98 },
  shop_al_kharid_general: { tintHex: '#C0822C', clothMix: 0.95, clothLift: 1.0 },
  dommik: { tintHex: '#A66838', clothMix: 0.94, clothLift: 0.98 },
  shop_dommik: { tintHex: '#A66838', clothMix: 0.94, clothLift: 0.98 },
  louie_legs: { tintHex: '#8A5634', clothMix: 0.94, clothLift: 0.98 },
  shop_louie_legs: { tintHex: '#8A5634', clothMix: 0.94, clothLift: 0.98 },
  karim: { tintHex: '#BA5C28', clothMix: 0.95, clothLift: 1.0 },
  shop_karim: { tintHex: '#BA5C28', clothMix: 0.95, clothLift: 1.0 },
  ali_morrisane: { tintHex: '#3E4EA8', clothMix: 0.95, clothLift: 1.0 },
  shop_karamja_general: { tintHex: '#6C8A28', clothMix: 0.95, clothLift: 1.0 },
  zambo: { tintHex: '#C87822', clothMix: 0.95, clothLift: 1.02 },
  shop_corsair_general: { tintHex: '#1E7A8C', clothMix: 0.95, clothLift: 1.0 },
  lidio: { tintHex: '#2E8654', clothMix: 0.94, clothLift: 0.98 },
};

function getBossVariantVisual(typeId: string): BossVariantVisual {
  const override = NPC_PALETTE_OVERRIDES[typeId];
  if (override) {
    return { scaleMult: 1.0, ...override };
  }
  return { scaleMult: 1.0 };
}

function isEmissiveOrGlowMaterial(mat: BaseMaterial3D): boolean {
  const lbl = (mat.label || '').toLowerCase();
  if (
    lbl.includes('emissive') ||
    lbl.includes('emit_') ||
    lbl.includes('glow') ||
    lbl.includes('eyes') ||
    lbl.includes('fire') ||
    lbl.includes('flame') ||
    lbl.includes('arcane') ||
    lbl.includes('spectral') ||
    lbl.includes('lava') ||
    lbl.includes('magma') ||
    lbl.includes('runes')
  ) {
    return true;
  }
  return mat instanceof Material3D && Boolean(mat.emissive);
}

function isMetallicTrimMaterial(mat: BaseMaterial3D): boolean {
  if (mat instanceof Material3D && (mat.metallic ?? 0) >= 0.45) return true;
  const lbl = (mat.label || '').toLowerCase();
  return (
    lbl.includes('gold') ||
    lbl.includes('brass') ||
    lbl.includes('bronze') ||
    lbl.includes('steel') ||
    lbl.includes('iron') ||
    lbl.includes('plate') ||
    lbl.includes('metal')
  );
}

interface VisibleNpcSlot {
  tracked: TrackedNpcVisual;
  distSq: number;
}

function compareVisibleNpcs(a: VisibleNpcSlot, b: VisibleNpcSlot): number {
  return a.distSq - b.distSq;
}

export interface TrackedNpcVisual {
  state: NpcPublicState;
  archetype: NpcArchetype;
  resolvedModelId: string;
  prevX: number;
  prevZ: number;
  currX: number;
  currZ: number;
  interpStartX: number;
  interpStartZ: number;
  interpDurationMs: number;
  errX: number;
  errZ: number;
  lastMoveTick: number;
  serverPrevX: number;
  serverPrevZ: number;
  serverCurrX: number;
  serverCurrZ: number;
  wasMovingStep: boolean;
  plane: Plane;
  tickStartMs: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  currentYaw: number;
  targetYaw: number;
  isMoving: boolean;
  lastSeenTick: number;
  lastCombatMs: number;
  lastHp: number;
  hitFlinchTimer: number;
  lastAnimId: AnimId;
  attackTriggeredTick: number;
  pendingAttack: boolean;
  baseScale: number;
  visible: boolean;

  // Pixi3D rigged / static visual
  container: Container3D | null;
  modelRoot: Container3D | null;
  model: Model3D | null;
  shadowMesh: Mesh3D | null;
  rippleMesh: Mesh3D | null;
  fader: ClipCrossFader | null;
  currentClip: string;
  mountedModelId: string;
  mountedIsFallback: boolean;
  isRigged: boolean;
  shadowCasting: boolean;
  staticFallbackMesh: Mesh3D | null;
}

export class NpcRenderer {
  public readonly group = new Container3D({ label: 'HDOS_NPCs' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly getWaterSurfaceY: (wx: number, wz: number) => number;
  private readonly npcs = new Map<number, TrackedNpcVisual>();

  // Shared cached variant material lists so identical NPCs/bosses auto-instance via BonePit with zero leaks!
  private readonly variantMatCache = new Map<string, BaseMaterial3D[]>();
  private readonly staticVariantMatCache = new Map<string, BaseMaterial3D>();
  private readonly ownedVariantMats = new Set<BaseMaterial3D>();
  private duckRippleRes: DuckRippleResources | null = null;

  // Reused per-frame sort buffers (zero GC churn!)
  private readonly visibleListBuf: VisibleNpcSlot[] = [];
  private readonly visibleSlotPool: VisibleNpcSlot[] = [];

  private activePlane: Plane = 0;
  private visibleCount = 0;
  private shadowsEnabled = true;
  private hideNpcs = false;
  private animElapsedSec = 0;
  private disposed = false;
  private unsubAssets: (() => void) | null = null;
  // Adaptive server tick cadence & jitter EMA for silky NPC locomotion under 200-300ms RTT + ±50ms jitter
  private lastCadenceTick = -1;
  private lastCadenceMs = 0;
  private emaTickMs = TICK_MS;
  private emaJitterMs = 0;

  constructor(
    worldMap: WorldMapData,
    assets: AssetLoader,
    getWaterSurfaceY?: (wx: number, wz: number) => number
  ) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.getWaterSurfaceY = getWaterSurfaceY ?? (() => -0.18);

    this.unsubAssets = this.assets.onNpcModelLoaded((modelId, asset) => {
      this.onNpcAssetLoaded(modelId, asset);
    });
  }

  private sampleNpcHeight(arch: NpcArchetype, plane: Plane, wx: number, wz: number): number {
    const wy = getTileHeight(this.worldMap, plane, wx, wz);
    if (plane === 0 && isSwimmingDuckNpc(arch.typeId, arch.modelId)) {
      // Seat swimming river/pond ducks cleanly IN the local water surface (River Lum, Lumbridge/Draynor/Falador ponds)
      return Math.max(wy, this.getWaterSurfaceY(wx, wz) - 0.015);
    }
    return wy;
  }

  private applyNpcShadowFlags(tracked: TrackedNpcVisual, castShadow: boolean, receiveShadow: boolean): void {
    tracked.shadowCasting = castShadow;
    if (!tracked.modelRoot) return;
    tracked.modelRoot.traverse((node) => {
      if (node instanceof Mesh3D) {
        const mat = node.material;
        const isGlow = Boolean(mat && isEmissiveOrGlowMaterial(mat));
        node.castShadow = isGlow ? false : castShadow;
        node.receiveShadow = isGlow ? false : receiveShadow;
        node.invalidate();
      }
    });
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    for (const tracked of this.npcs.values()) {
      const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, tracked.resolvedModelId);
      const noShadow = isTranslucentNpc(tracked.archetype.typeId, tracked.resolvedModelId) || isDuck;
      if (tracked.shadowMesh) {
        // Use crisp directional shadow map in HDOS modes; keep blob shadow in Classic 2007 (never on swimming ducks!)
        tracked.shadowMesh.visible = !enabled && !isDuck;
      }
      this.applyNpcShadowFlags(tracked, enabled && !noShadow, enabled);
    }
  }

  /**
   * RuneLite Entity Hider: hide all NPC visuals & overlays cleanly with zero draw calls or bone updates!
   */
  public setHideNpcs(hide: boolean): void {
    const next = Boolean(hide);
    if (this.hideNpcs === next) return;
    this.hideNpcs = next;
    this.group.visible = !next;
    if (next) {
      this.visibleCount = 0;
      for (const tracked of this.npcs.values()) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
    }
  }

  public isHideNpcs(): boolean {
    return this.hideNpcs;
  }

  public getRequiredModelIds(): string[] {
    const ids = new Set<string>(EXTRA_RIGGED_NPC_MODEL_IDS);
    for (let i = 0; i < NPC_ARCHETYPES.length; i++) {
      ids.add(NPC_ARCHETYPES[i].modelId);
    }
    return Array.from(ids);
  }

  private resolveModelId(arch: NpcArchetype, sheared: boolean): string {
    if (arch.isShearableSheep || arch.modelId === 'sheep_woolly') {
      return sheared ? 'sheep_sheared' : 'sheep_woolly';
    }
    return arch.modelId;
  }

  /**
   * Compute center world position for 1x1 or 2x2 SW-anchored OSRS NPCs.
   * Per shared/worldMap.ts: tx in [x..x+size-1], tz in [z-size+1..z].
   */
  private tileToNpcWorldCenter(tx: number, tz: number, size: 1 | 2): [number, number] {
    return [tx + size * 0.5, tz + 1.0 - size * 0.5];
  }

  private recordTickCadence(tick: number, now: number): void {
    if (this.lastCadenceTick >= 0) {
      const tickDelta = tick - this.lastCadenceTick;
      if (tickDelta > 0 && tickDelta <= 3) {
        const perTickMs = (now - this.lastCadenceMs) / tickDelta;
        if (perTickMs >= 320 && perTickMs <= 1050) {
          const absErr = Math.abs(perTickMs - this.emaTickMs);
          this.emaJitterMs = Math.min(90, this.emaJitterMs * 0.8 + absErr * 0.2);
          const clampedSample = Math.max(520, Math.min(680, perTickMs));
          this.emaTickMs = Math.max(520, Math.min(680, this.emaTickMs * 0.82 + clampedSample * 0.18));
        }
        this.lastCadenceTick = tick;
        this.lastCadenceMs = now;
      } else if (tickDelta < -50 || tickDelta > 3) {
        this.lastCadenceTick = tick;
        this.lastCadenceMs = now;
      }
    } else {
      this.lastCadenceTick = tick;
      this.lastCadenceMs = now;
    }
  }

  private getAdaptiveStepDurationMs(): number {
    const jitterCushion = Math.min(36, Math.max(0, this.emaJitterMs * 0.5));
    return Math.max(540, Math.min(730, this.emaTickMs + jitterCushion));
  }

  public applyTickNpcs(
    tick: number,
    activePlane: Plane,
    npcs: readonly NpcPublicState[],
    source: TickFrameSource = 'full'
  ): void {
    this.activePlane = activePlane;
    // v4 S2C_SELF_TICK frames carry stale T-1 sector NPC snapshots — never re-tick or rewind NPCs on 'self'!
    if (source === 'self') return;

    const now = performance.now();
    this.recordTickCadence(tick, now);
    const adaptiveStepMs = this.getAdaptiveStepDurationMs();

    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      const arch = getNpcArchetype(n.typeId) ?? getNpcArchetypeByIndex(n.typeIndex) ?? NPC_ARCHETYPES[0];
      const resolvedModelId = this.resolveModelId(arch, n.sheared);
      const [wx, wz] = this.tileToNpcWorldCenter(n.x, n.z, arch.size);
      const wy = this.sampleNpcHeight(arch, n.plane, wx, wz);

      let tracked = this.npcs.get(n.id);
      if (!tracked) {
        const yaw = osrsFacingToYaw(n.facing);
        const initialMoved =
          (n.prevX !== n.x || n.prevZ !== n.z) && Math.hypot(n.x - n.prevX, n.z - n.prevZ) <= 3;
        const [startWx, startWz] = initialMoved ? this.tileToNpcWorldCenter(n.prevX, n.prevZ, arch.size) : [wx, wz];
        const startWy = initialMoved ? this.sampleNpcHeight(arch, n.plane, startWx, startWz) : wy;
        tracked = {
          state: n,
          archetype: arch,
          resolvedModelId,
          prevX: n.prevX,
          prevZ: n.prevZ,
          currX: n.x,
          currZ: n.z,
          interpStartX: initialMoved ? n.prevX : n.x,
          interpStartZ: initialMoved ? n.prevZ : n.z,
          interpDurationMs: adaptiveStepMs,
          errX: 0,
          errZ: 0,
          lastMoveTick: tick,
          serverPrevX: n.prevX,
          serverPrevZ: n.prevZ,
          serverCurrX: n.x,
          serverCurrZ: n.z,
          wasMovingStep: initialMoved,
          plane: n.plane,
          tickStartMs: now,
          worldX: startWx,
          worldY: startWy,
          worldZ: startWz,
          currentYaw: yaw,
          targetYaw: yaw,
          isMoving: initialMoved,
          lastSeenTick: tick,
          lastCombatMs: n.inCombat || n.hp < n.maxHp ? now : 0,
          lastHp: n.hp,
          hitFlinchTimer: 0,
          lastAnimId: n.animId,
          attackTriggeredTick: isNpcAttackAnim(n.animId) ? tick : -999,
          pendingAttack: isNpcAttackAnim(n.animId),
          baseScale: (arch.scale ?? 1.0) * getBossVariantVisual(arch.typeId).scaleMult,
          visible: false,
          container: null,
          modelRoot: null,
          model: null,
          shadowMesh: null,
          rippleMesh: null,
          fader: null,
          currentClip: '',
          mountedModelId: '',
          mountedIsFallback: true,
          isRigged: false,
          shadowCasting: false,
          staticFallbackMesh: null,
        };
        this.npcs.set(n.id, tracked);
      } else {
        tracked.state = n;
        tracked.archetype = arch;
        tracked.resolvedModelId = resolvedModelId;
        tracked.lastSeenTick = tick;
        if (n.inCombat || n.hp < n.maxHp) {
          tracked.lastCombatMs = now;
        }
        // Trigger visceral damage hit-flinch recoil whenever HP drops!
        if (n.hp < tracked.lastHp && !n.dead) {
          tracked.hitFlinchTimer = 0.22;
        }
        tracked.lastHp = n.hp;

        // Edge-triggered attack detection (1 server attack cycle = 1 crisp swing; covers 2t monsters & 3t Jad telegraph!)
        const isAtk = isNpcAttackAnim(n.animId);
        const wasAtk = isNpcAttackAnim(tracked.lastAnimId);
        if (n.dead) {
          tracked.pendingAttack = false;
          tracked.hitFlinchTimer = 0;
        } else if (isAtk && (!wasAtk || tick < tracked.attackTriggeredTick || tick >= tracked.attackTriggeredTick + 3)) {
          tracked.pendingAttack = true;
          tracked.attackTriggeredTick = tick;
        }
        tracked.lastAnimId = n.animId;

        const serverMoved = n.prevX !== n.x || n.prevZ !== n.z;
        const tickLag = tracked.lastMoveTick - tick;
        const isDuplicateTick = tickLag >= 0 && tickLag <= 50;
        const isStaleReplay =
          serverMoved &&
          tick - tracked.lastMoveTick >= 0 &&
          tick - tracked.lastMoveTick <= 1 &&
          n.prevX === tracked.serverPrevX &&
          n.prevZ === tracked.serverPrevZ &&
          n.x === tracked.serverCurrX &&
          n.z === tracked.serverCurrZ;

        if (!isDuplicateTick && !isStaleReplay) {
          const jumped =
            tracked.plane !== n.plane ||
            Math.hypot(n.x - n.prevX, n.z - n.prevZ) > 3 ||
            Math.hypot(n.x - tracked.currX, n.z - tracked.currZ) > 3;

          tracked.plane = n.plane;
          tracked.lastMoveTick = tick;
          tracked.serverPrevX = n.prevX;
          tracked.serverPrevZ = n.prevZ;
          tracked.serverCurrX = n.x;
          tracked.serverCurrZ = n.z;

          if (jumped) {
            tracked.prevX = n.x;
            tracked.prevZ = n.z;
            tracked.currX = n.x;
            tracked.currZ = n.z;
            tracked.interpStartX = n.x;
            tracked.interpStartZ = n.z;
            tracked.interpDurationMs = adaptiveStepMs;
            tracked.errX = 0;
            tracked.errZ = 0;
            tracked.wasMovingStep = false;
            tracked.worldX = wx;
            tracked.worldY = wy;
            tracked.worldZ = wz;
            tracked.targetYaw = osrsFacingToYaw(n.facing);
            tracked.currentYaw = tracked.targetYaw;
            tracked.isMoving = false;
            tracked.hitFlinchTimer = 0;
          } else {
            // Invert SW-anchored tileToNpcWorldCenter for C0-continuous live visual anchor + smooth error decay!
            const visTileX = tracked.worldX - arch.size * 0.5;
            const visTileZ = tracked.worldZ - (1.0 - arch.size * 0.5);
            const distToPrev = Math.hypot(visTileX - n.prevX, visTileZ - n.prevZ);

            tracked.prevX = n.prevX;
            tracked.prevZ = n.prevZ;
            tracked.currX = n.x;
            tracked.currZ = n.z;
            tracked.wasMovingStep = serverMoved;

            if (serverMoved) {
              if (distToPrev <= NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = visTileX;
                tracked.interpStartZ = visTileZ;
                tracked.errX = 0;
                tracked.errZ = 0;
              } else {
                tracked.interpStartX = n.prevX;
                tracked.interpStartZ = n.prevZ;
                tracked.errX = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileX - n.prevX));
                tracked.errZ = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileZ - n.prevZ));
              }
              tracked.interpDurationMs = adaptiveStepMs;
              tracked.isMoving = true;
            } else {
              const distToCurr = Math.hypot(visTileX - n.x, visTileZ - n.z);
              if (distToCurr > 0.008 && distToCurr <= NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = visTileX;
                tracked.interpStartZ = visTileZ;
                tracked.errX = 0;
                tracked.errZ = 0;
                tracked.interpDurationMs = Math.max(85, Math.min(280, distToCurr * adaptiveStepMs));
              } else if (distToCurr > NPC_C0_CONTINUITY_MAX_DIST) {
                tracked.interpStartX = n.x;
                tracked.interpStartZ = n.z;
                tracked.errX = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileX - n.x));
                tracked.errZ = Math.max(-NPC_MAX_ABSORB_ERR_TILES, Math.min(NPC_MAX_ABSORB_ERR_TILES, visTileZ - n.z));
                tracked.interpDurationMs = adaptiveStepMs;
              } else {
                tracked.interpStartX = n.x;
                tracked.interpStartZ = n.z;
                tracked.errX = 0;
                tracked.errZ = 0;
                tracked.interpDurationMs = adaptiveStepMs;
                tracked.worldX = wx;
                tracked.worldY = wy;
                tracked.worldZ = wz;
              }
              tracked.isMoving = false;
            }
            tracked.targetYaw = osrsFacingToYaw(n.facing);
          }
          tracked.tickStartMs = now;
        } else {
          tracked.plane = n.plane;
        }
      }
    }

    // Despawn NPCs no longer in AOI
    for (const [id, tracked] of this.npcs) {
      if (tracked.lastSeenTick !== tick) {
        this.destroyNpcVisual(tracked);
        this.npcs.delete(id);
      }
    }
  }

  private onNpcAssetLoaded(modelId: string, _asset: NpcModelAsset): void {
    if (this.disposed) return;

    // Collect & detach active visuals referencing this modelId BEFORE destroying old variant materials!
    const toRemount: Array<{ tracked: TrackedNpcVisual; wantRigged: boolean; wasVisible: boolean }> = [];
    for (const tracked of this.npcs.values()) {
      if (tracked.resolvedModelId === modelId && tracked.container) {
        toRemount.push({
          tracked,
          wantRigged: tracked.isRigged || tracked.mountedIsFallback,
          wasVisible: tracked.visible,
        });
        this.destroyNpcVisual(tracked);
      }
    }

    // Drop any cached variant materials built against fallback materials for this modelId
    for (const [k, mats] of this.variantMatCache) {
      if (k.startsWith(`${modelId}:`)) {
        this.destroyOwnedMaterials(mats);
        this.variantMatCache.delete(k);
      }
    }
    for (const [k, mat] of this.staticVariantMatCache) {
      if (k.startsWith(`${modelId}:`)) {
        this.destroyOwnedMaterial(mat);
        this.staticVariantMatCache.delete(k);
      }
    }

    for (let i = 0; i < toRemount.length; i++) {
      const { tracked, wantRigged, wasVisible } = toRemount[i];
      this.mountNpcVisual(tracked, wantRigged);
      if (!wasVisible || this.hideNpcs) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
    }
  }

  private destroyOwnedMaterial(mat: BaseMaterial3D): void {
    if (this.ownedVariantMats.delete(mat)) {
      mat.destroy();
    }
  }

  private destroyOwnedMaterials(mats: readonly BaseMaterial3D[]): void {
    for (let i = 0; i < mats.length; i++) {
      this.destroyOwnedMaterial(mats[i]);
    }
  }

  private hasVariantOverrides(variant: BossVariantVisual): boolean {
    return Boolean(
      variant.tintHex ||
        variant.metalTintHex ||
        variant.runeEmissiveHex ||
        variant.emissiveHex ||
        (variant.alpha !== undefined && variant.alpha < 1)
    );
  }

  /**
   * Smart material-targeted PBR variant cloning:
   * - Emissive / glow / eye / rune materials stay untouched (unless `runeEmissiveHex` is explicitly requested)
   * - Separate metallic gold/steel/brass trims stay pure metallic (unless `metalTintHex` or wight `alpha` is set)
   * - Primary matte/cloth materials attach `osrsNpcClothPaletteBit` (skin/sclera/outline-protected fragment cloth recolor!)
   *   so 256/256 NPCs wear vivid, unmistakable medieval outfits with ZERO skin/face tint leak!
   */
  private cloneMaterialForVariant(
    src: BaseMaterial3D,
    modelId: string,
    variant: BossVariantVisual,
    hasDedicatedClothMat: boolean
  ): BaseMaterial3D {
    const isGlow = isEmissiveOrGlowMaterial(src);
    if (isGlow) {
      if (variant.runeEmissiveHex && src instanceof Material3D) {
        const hex = hexToRgbNumber(variant.runeEmissiveHex);
        const cloned = src.clone({
          baseColor: hex,
          emissive: { color: hex, strength: 1.6 },
        });
        this.ownedVariantMats.add(cloned);
        return cloned;
      }
      return src;
    }

    const isMetal = isMetallicTrimMaterial(src);
    const alphaOpts =
      variant.alpha !== undefined && variant.alpha < 1
        ? { alphaMode: 'blend' as const, alpha: variant.alpha }
        : {};
    const emissiveOpt =
      variant.emissiveHex && variant.emissiveIntensity
        ? { color: hexToRgbNumber(variant.emissiveHex), strength: variant.emissiveIntensity }
        : undefined;

    if (isMetal) {
      const metalHex = variant.metalTintHex ?? (hasDedicatedClothMat ? undefined : variant.tintHex);
      if (!metalHex && variant.alpha === undefined && !emissiveOpt) return src;
      const tint = metalHex ? hexToRgbNumber(metalHex) : undefined;
      const cloned =
        src instanceof Material3D
          ? src.clone({
              ...(tint !== undefined ? { baseColor: tint } : {}),
              ...alphaOpts,
              ...(emissiveOpt ? { emissive: emissiveOpt } : {}),
            })
          : src.clone({
              ...(tint !== undefined ? { baseColor: tint } : {}),
              ...alphaOpts,
            });
      this.ownedVariantMats.add(cloned);
      return cloned;
    }

    if (!variant.tintHex && variant.alpha === undefined && !emissiveOpt) {
      return src;
    }

    // Use skin-safe `osrsNpcClothPaletteBit` for all non-metallic cloth/matte palette overrides!
    if (variant.tintHex && src instanceof Material3D) {
      const existingBits = src.extraBits ?? [];
      const hasBit = existingBits.includes(osrsNpcClothPaletteBit);
      const cloned = src.clone({
        ...alphaOpts,
        ...(emissiveOpt ? { emissive: emissiveOpt } : {}),
        extraBits: hasBit ? existingBits : [...existingBits, osrsNpcClothPaletteBit],
      });
      const lin: [number, number, number] = [1, 1, 1];
      hexToLinearTuple(variant.tintHex, lin);
      const mode = getClothChannelModeForModel(modelId);
      const mixAmt = variant.clothMix ?? 0.9;
      const lift = variant.clothLift ?? 1.0;
      cloned.data.clothColor = [lin[0], lin[1], lin[2], mixAmt];
      cloned.data.clothParams = [mode, lift, 0, 0];
      this.ownedVariantMats.add(cloned);
      return cloned;
    }

    const tint = variant.tintHex ? hexToRgbNumber(variant.tintHex) : undefined;
    const cloned =
      src instanceof Material3D
        ? src.clone({
            ...(tint !== undefined ? { baseColor: tint } : {}),
            ...alphaOpts,
            ...(emissiveOpt ? { emissive: emissiveOpt } : {}),
          })
        : src.clone({
            ...(tint !== undefined ? { baseColor: tint } : {}),
            ...alphaOpts,
          });
    this.ownedVariantMats.add(cloned);
    return cloned;
  }

  private getOrCreateVariantMaterials(
    modelId: string,
    typeId: string,
    sourceMaterials: readonly BaseMaterial3D[],
    variant: BossVariantVisual
  ): BaseMaterial3D[] | undefined {
    if (!this.hasVariantOverrides(variant)) return undefined;
    const key = `${modelId}:${typeId}`;
    const cached = this.variantMatCache.get(key);
    if (cached && cached.length === sourceMaterials.length) return cached;
    if (cached) {
      this.destroyOwnedMaterials(cached);
      this.variantMatCache.delete(key);
    }
    if (this.variantMatCache.size >= MAX_VARIANT_MAT_CACHE) {
      const oldestKey = this.variantMatCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldMats = this.variantMatCache.get(oldestKey);
        if (oldMats) this.destroyOwnedMaterials(oldMats);
        this.variantMatCache.delete(oldestKey);
      }
    }
    let hasDedicatedClothMat = false;
    for (let i = 0; i < sourceMaterials.length; i++) {
      const m = sourceMaterials[i];
      if (!isEmissiveOrGlowMaterial(m) && !isMetallicTrimMaterial(m)) {
        hasDedicatedClothMat = true;
        break;
      }
    }
    const created: BaseMaterial3D[] = new Array(sourceMaterials.length);
    for (let i = 0; i < sourceMaterials.length; i++) {
      created[i] = this.cloneMaterialForVariant(sourceMaterials[i], modelId, variant, hasDedicatedClothMat);
    }
    this.variantMatCache.set(key, created);
    return created;
  }

  private getOrCreateStaticVariantMaterial(
    modelId: string,
    typeId: string,
    baseMat: Material3D,
    variant: BossVariantVisual
  ): BaseMaterial3D {
    if (!this.hasVariantOverrides(variant)) return baseMat;
    const key = `${modelId}:${typeId}:static`;
    const cached = this.staticVariantMatCache.get(key);
    if (cached) return cached;
    if (this.staticVariantMatCache.size >= MAX_VARIANT_MAT_CACHE) {
      const oldestKey = this.staticVariantMatCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldMat = this.staticVariantMatCache.get(oldestKey);
        if (oldMat) this.destroyOwnedMaterial(oldMat);
        this.staticVariantMatCache.delete(oldestKey);
      }
    }
    const created = this.cloneMaterialForVariant(baseMat, modelId, variant, false);
    this.staticVariantMatCache.set(key, created);
    return created;
  }

  private mountNpcVisual(tracked: TrackedNpcVisual, rigged: boolean, castSunShadowOverride?: boolean): void {
    this.destroyNpcVisual(tracked);

    const modelId = tracked.resolvedModelId;
    const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, modelId);
    const asset = this.assets.getNpcModelSync(modelId);
    const isTranslucent = isTranslucentNpc(tracked.archetype.typeId, modelId);
    const variant = getBossVariantVisual(tracked.archetype.typeId);
    const scale = (tracked.archetype.scale ?? 1.0) * variant.scaleMult;
    tracked.baseScale = scale;

    const container = new Container3D({ label: `NPC_${tracked.state.id}_${modelId}` });

    const shadowRes = getBlobShadowResources();
    const shadowMesh = new Mesh3D({
      label: 'NPC_BlobShadow',
      geometry: shadowRes.geometry,
      material: shadowRes.material,
      castShadow: false,
      receiveShadow: false,
    });
    const shScale = getNpcBlobShadowScale(modelId, tracked.archetype.size, scale);
    shadowMesh.position.y = 0.03;
    shadowMesh.scale.set(shScale, 1, shScale);
    shadowMesh.visible = !this.shadowsEnabled && !isDuck;
    container.addChild(shadowMesh);

    let rippleMesh: Mesh3D | null = null;
    if (isDuck) {
      if (!this.duckRippleRes) {
        this.duckRippleRes = buildDuckRippleResources();
      }
      rippleMesh = new Mesh3D({
        label: 'NPC_DuckWaterRipple',
        geometry: this.duckRippleRes.geometry,
        material: this.duckRippleRes.material,
        castShadow: false,
        receiveShadow: false,
      });
      // Container rests at waterY - 0.015 -> +0.032 sits cleanly at waterY + 0.017 (zero z-fighting!)
      rippleMesh.position.y = 0.032;
      container.addChild(rippleMesh);
    }

    const allowSunShadow = this.shadowsEnabled && !isTranslucent && !isDuck;
    const castSunShadow = castSunShadowOverride !== undefined ? castSunShadowOverride && allowSunShadow : allowSunShadow;

    if (rigged && asset?.source) {
      // Auto-instanced BonePit animated Model3D!
      const useCoalesced = Boolean(asset.skinnedParts && asset.skinnedParts.length > 0);
      const variantMats = useCoalesced
        ? undefined
        : this.getOrCreateVariantMaterials(
            modelId,
            tracked.archetype.typeId,
            asset.source.materials,
            variant
          );
      const model = new Model3D({
        label: `NpcModel_${modelId}`,
        source: asset.source,
        autoUpdate: false,
        castShadow: castSunShadow,
        receiveShadow: this.shadowsEnabled,
        materials: variantMats,
      });

      // Wave 16H Skinned NPC Coalescing: replaces 6-7 individual body/gear SkinnedMeshes with 1-3
      // coalesced skinned Mesh3Ds bound to the exact same model.skeletons[0] (-70 to -105 city DE calls!)
      if (useCoalesced && asset.skinnedParts && model.skeletons.length === 1) {
        const rawMeshes: Mesh3D[] = [];
        model.traverse((node) => {
          if (node instanceof Mesh3D) rawMeshes.push(node);
        });
        for (let i = 0; i < rawMeshes.length; i++) {
          rawMeshes[i].visible = false;
          rawMeshes[i].castShadow = false;
          rawMeshes[i].parent?.removeChild(rawMeshes[i]);
        }
        const coalBaseMats = asset.skinnedParts.map((p) => p.material);
        const coalVariantMats = this.getOrCreateVariantMaterials(
          `${modelId}:coal`,
          tracked.archetype.typeId,
          coalBaseMats,
          variant
        );
        const skel = model.skeletons[0];
        for (let i = 0; i < asset.skinnedParts.length; i++) {
          const part = asset.skinnedParts[i];
          const mat = coalVariantMats ? coalVariantMats[i] : part.material;
          const isGlow = isEmissiveOrGlowMaterial(mat);
          const coalMesh = new Mesh3D({
            label: `NpcCoal_${modelId}_${i}`,
            geometry: part.geometry,
            material: mat,
            skeleton: skel,
            castShadow: isGlow ? false : castSunShadow,
            receiveShadow: isGlow ? false : this.shadowsEnabled,
          });
          model.addChild(coalMesh);
        }
      }

      model.scale.set(scale, scale, scale);
      container.addChild(model);

      const fader = model.player ? new ClipCrossFader(model.player) : null;

      tracked.container = container;
      tracked.modelRoot = model;
      tracked.model = model;
      tracked.shadowMesh = shadowMesh;
      tracked.rippleMesh = rippleMesh;
      tracked.fader = fader;
      tracked.currentClip = '';
      tracked.mountedModelId = modelId;
      tracked.mountedIsFallback = asset.isFallback;
      tracked.isRigged = true;
      tracked.shadowCasting = castSunShadow;
      tracked.staticFallbackMesh = null;

      this.playNpcClip(tracked, mapServerAnimToNpcClip(tracked.state.animId, tracked.isMoving, tracked.state.dead));
      // Apply initial desynchronized pose immediately on frame 0 so spawning herds never flash in lockstep!
      if (fader) {
        fader.update(0);
      }
    } else if (asset) {
      const staticMat = this.getOrCreateStaticVariantMaterial(
        modelId,
        tracked.archetype.typeId,
        asset.staticMaterial,
        variant
      );
      const mesh = new Mesh3D({
        label: `NpcStatic_${modelId}`,
        geometry: asset.staticGeometry,
        material: staticMat,
        castShadow: castSunShadow,
        receiveShadow: this.shadowsEnabled,
      });
      mesh.scale.set(scale, scale, scale);
      container.addChild(mesh);

      tracked.container = container;
      tracked.modelRoot = mesh;
      tracked.model = null;
      tracked.staticFallbackMesh = mesh;
      tracked.shadowMesh = shadowMesh;
      tracked.rippleMesh = rippleMesh;
      tracked.fader = null;
      tracked.currentClip = '';
      tracked.mountedModelId = modelId;
      tracked.mountedIsFallback = asset.isFallback;
      tracked.isRigged = false;
      tracked.shadowCasting = castSunShadow;
    }

    container.position.set(tracked.worldX, tracked.worldY, tracked.worldZ);
    if (tracked.modelRoot) tracked.modelRoot.rotation.y = tracked.currentYaw;
    tracked.visible = true;
    this.group.addChild(container);
  }

  private destroyNpcVisual(tracked: TrackedNpcVisual): void {
    if (tracked.fader) {
      tracked.fader.stopAll();
      tracked.fader = null;
    }
    if (tracked.container) {
      this.group.removeChild(tracked.container);
      // Destroy ONLY node wrappers + Model3D skeletons/player; NEVER shared geometries or materials!
      tracked.container.destroy({ children: true });
      tracked.container = null;
    }
    tracked.modelRoot = null;
    tracked.model = null;
    tracked.shadowMesh = null;
    tracked.rippleMesh = null;
    tracked.staticFallbackMesh = null;
    tracked.currentClip = '';
    tracked.mountedModelId = '';
    tracked.visible = false;
  }

  private playNpcClip(tracked: TrackedNpcVisual, clipName: 'idle' | 'walk' | 'attack' | 'death'): void {
    const player = tracked.model?.player;
    const fader = tracked.fader;
    if (!player || !fader) return;

    let resolved = player.getAnimation(clipName)
      ? clipName
      : player.getAnimation('idle')
        ? 'idle'
        : player.animationLabels[0];
    if (!resolved) return;

    if (resolved === 'attack') {
      // Only fire a fresh attack swing when edge-triggered by a new server attack cycle (kills double-firing!)
      if (tracked.pendingAttack) {
        tracked.pendingAttack = false;
        fader.transitionTo('attack', NPC_CROSSFADE_SEC, false, true);
        if (fader.current) fader.current.animationSpeed = 1.0;
        tracked.currentClip = 'attack';
        return;
      }
      // Let active attack swing finish cleanly; once finished during server animUntilTick tail, blend back to walk/idle!
      if (tracked.currentClip === 'attack' && fader.current?.playing) return;
      const postAttack = tracked.isMoving && player.getAnimation('walk') ? 'walk' : 'idle';
      resolved = player.getAnimation(postAttack) ? postAttack : player.animationLabels[0];
      if (!resolved) return;
    }

    // Never interrupt an active death clip; let a triggered attack swing finish before returning to idle
    if (tracked.currentClip === 'death' && tracked.state.dead) return;
    if (tracked.currentClip === 'attack' && resolved === 'idle' && fader.current?.playing) return;
    if (tracked.currentClip === resolved) return;

    const loop = resolved !== 'death';
    fader.transitionTo(resolved, NPC_CROSSFADE_SEC, loop, false);
    if (fader.current) {
      if (loop) {
        // Desynchronize phase & tempo (0.86..1.14x) on EVERY idle/walk transition so herds NEVER sync into clones!
        fader.current.animationSpeed = npcAnimSpeed(tracked.state.id);
        const dur = fader.current.animation.duration;
        if (dur > 0.05) {
          fader.current.time = npcPhaseUnit(tracked.state.id) * dur;
        }
      } else {
        fader.current.animationSpeed = 1.0;
      }
    }
    tracked.currentClip = resolved;
  }

  /**
   * Layer unmistakable procedural wildlife, boss & monster life onto every NPC:
   * - Rhythmic spider breathing/rock, paddling water ducks, hopping swamp frogs, bobbing coastal seagulls
   * - Eerie floating ghosts & Barrows wights, heavy boss chest-heave & attack lunge
   * - Visible idle breathing on ALL 58 NPCs + visceral damage hit-flinch recoil!
   */
  private applyNpcProceduralLife(tracked: TrackedNpcVisual, clampedDt: number, elapsedSec: number): void {
    const root = tracked.modelRoot;
    if (!root) return;

    const base = tracked.baseScale;
    if (tracked.state.dead) {
      root.position.set(0, 0, 0);
      root.rotation.set(0, tracked.currentYaw, 0);
      root.scale.set(base, base, base);
      if (tracked.rippleMesh) tracked.rippleMesh.visible = false;
      return;
    }

    const speedMult = npcAnimSpeed(tracked.state.id);
    const phaseOff = npcPhaseUnit(tracked.state.id) * Math.PI * 2;
    const tInd = elapsedSec * speedMult;
    const phase = tInd * 2.4 + phaseOff;
    const mid = tracked.resolvedModelId;
    const typeId = tracked.archetype.typeId;

    let offsetY = 0;
    let pitchX = 0;
    let rollZ = 0;
    let syMult = 1.0;

    if (mid === 'duck') {
      // Gentle buoyant water bob (<= +/-0.015m so duck stays seated IN water, never popping above!)
      offsetY += Math.sin(tInd * 3.2 + phaseOff) * 0.015;
      pitchX += Math.sin(tInd * 3.2 + phaseOff) * 0.042;
      rollZ += Math.cos(tInd * 2.3 + phaseOff * 1.3) * 0.048;
      if (tracked.rippleMesh) {
        tracked.rippleMesh.visible = true;
        const ripFreq = tracked.isMoving ? 3.8 : 2.3;
        const pulse = 0.88 + 0.18 * (0.5 + 0.5 * Math.sin(tInd * ripFreq + phaseOff));
        const wakeStretch = tracked.isMoving ? 1.18 : 1.0;
        tracked.rippleMesh.rotation.y = tracked.currentYaw;
        tracked.rippleMesh.scale.set(pulse, 1, pulse * wakeStretch);
      }
    } else if (mid === 'frog') {
      // Rhythmic swamp frog hop-bob + throat puff!
      const rawHop = Math.max(0, Math.sin(tInd * 3.1 + phaseOff));
      const hop = rawHop * rawHop * rawHop;
      offsetY += hop * 0.17;
      syMult += hop * 0.12 - (1 - hop) * 0.035;
      pitchX -= hop * 0.14;
    } else if (mid === 'seagull') {
      // Grounded coastal dock stance: alert head/wing sway with feet firmly planted on pier/shore!
      const sway = Math.sin(tInd * 2.6 + phaseOff);
      rollZ += sway * 0.05;
      syMult += Math.sin(tInd * 2.9 + phaseOff) * 0.02;
    } else if (isNativeHoveringNpc(typeId, mid)) {
      // Smooth ethereal hover for native-elevated GLBs (ghost, restless_ghost, shade, death_reaper, fairy; minY >= +0.12m!)
      const bobAmp = mid === 'fairy' ? 0.065 : 0.055;
      const bobFreq = mid === 'fairy' ? 2.8 : 2.1;
      offsetY += Math.sin(tInd * bobFreq + phaseOff) * bobAmp;
      rollZ += Math.sin(tInd * 1.35 + phaseOff * 0.7) * 0.032;
      pitchX += Math.sin(tInd * 1.6 + phaseOff) * 0.022;
    } else if (isBarrowsBrotherModel(mid)) {
      // Eerie tomb-wight levitation for all 6 Barrows Brothers (GLB minY = 0.0 -> floats cleanly +0.02..+0.11m!)
      offsetY += 0.065 + Math.sin(tInd * 2.2 + phaseOff) * 0.045;
      rollZ += Math.sin(tInd * 1.4 + phaseOff * 0.7) * 0.032;
    } else if (mid === 'giant_spider' || mid === 'deadly_red_spider' || mid === 'spider' || typeId.includes('spider')) {
      // Grounded arachnid breathing pulse with all 8 legs planted on terrain!
      const pulse = Math.sin(tInd * 2.8 + phaseOff);
      syMult += pulse * 0.022;
      rollZ += Math.sin(tInd * 1.9 + phaseOff * 1.1) * 0.022;
    } else if (COLOSSAL_BOSS_MODELS.has(mid)) {
      // Heavy menacing boss chest heave + attack lunge
      const heave = Math.sin(tInd * 2.0 + phaseOff);
      syMult += heave * 0.018;
      rollZ += Math.sin(tInd * 1.1 + phaseOff * 0.8) * 0.018;
      if (tracked.currentClip === 'attack' && tracked.fader?.current?.playing) {
        pitchX += 0.08;
      }
    } else if (!tracked.isMoving) {
      // Grounded breathing micro-accent (zero vertical foot lift!) complementing skeletal idle clips
      const breath = Math.sin(phase);
      syMult += breath * 0.012;
      rollZ += Math.sin(phase * 0.5) * 0.014;
    }

    // Visceral damage hit-flinch recoil on every player hit!
    if (tracked.hitFlinchTimer > 0) {
      tracked.hitFlinchTimer = Math.max(0, tracked.hitFlinchTimer - clampedDt);
      const u = 1 - tracked.hitFlinchTimer / 0.22;
      const recoil = Math.sin(u * Math.PI);
      pitchX -= 0.2 * recoil;
      syMult *= 1 - 0.075 * recoil;
    }

    root.position.set(0, offsetY, 0);
    root.rotation.set(pitchX, tracked.currentYaw, rollZ);
    root.scale.set(base, base * syMult, base);
  }

  public update(
    dt: number,
    focusX: number,
    focusZ: number,
    frustum?: NpcCameraFrustum2DLike | null
  ): void {
    const now = performance.now();
    const clampedDt = Math.min(dt, 0.1);
    this.animElapsedSec += clampedDt;

    if (this.hideNpcs) {
      this.group.visible = false;
      this.visibleCount = 0;
      for (const tracked of this.npcs.values()) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
      }
      return;
    }
    this.group.visible = true;

    let visCount = 0;

    for (const tracked of this.npcs.values()) {
      // Hide NPCs on planes above the player's active plane
      if (tracked.plane > this.activePlane) {
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
        continue;
      }

      if (tracked.errX !== 0 || tracked.errZ !== 0) {
        const errDecay = Math.exp(-NPC_ERR_DECAY_RATE * clampedDt);
        tracked.errX *= errDecay;
        tracked.errZ *= errDecay;
        if (Math.abs(tracked.errX) < 1e-4) tracked.errX = 0;
        if (Math.abs(tracked.errZ) < 1e-4) tracked.errZ = 0;
      }
      const dur = Math.max(1, tracked.interpDurationMs);
      const rawT = (now - tracked.tickStartMs) / dur;
      const t = Math.max(0, Math.min(1, rawT));
      const tileX = tracked.interpStartX + (tracked.currX - tracked.interpStartX) * t + tracked.errX;
      const tileZ = tracked.interpStartZ + (tracked.currZ - tracked.interpStartZ) * t + tracked.errZ;
      const [wx, wz] = this.tileToNpcWorldCenter(tileX, tileZ, tracked.archetype.size);
      const dxFocus = wx - focusX;
      const dzFocus = wz - focusZ;
      const distSq = dxFocus * dxFocus + dzFocus * dzFocus;
      if (distSq > NPC_VIS_DIST_SQ) {
        tracked.worldX = wx;
        tracked.worldZ = wz;
        tracked.visible = false;
        if (tracked.container) tracked.container.visible = false;
        continue;
      }
      if (frustum && distSq > NPC_FOCUS_KEEP_DIST_SQ) {
        const npcRadius =
          tracked.archetype.size === 2 || COLOSSAL_BOSS_MODELS.has(tracked.resolvedModelId) ? 4.5 : 2.5;
        if (!isNpcInFrustum2D(frustum, wx, wz, npcRadius)) {
          tracked.worldX = wx;
          tracked.worldZ = wz;
          tracked.visible = false;
          if (tracked.container) tracked.container.visible = false;
          continue;
        }
      }

      const wy = this.sampleNpcHeight(tracked.archetype, tracked.plane, wx, wz);

      const prevWx = tracked.worldX;
      const prevWz = tracked.worldZ;
      tracked.worldX = wx;
      tracked.worldY = wy;
      tracked.worldZ = wz;
      const frameMoved = Math.hypot(wx - prevWx, wz - prevWz) > 0.002;
      const settlingRemainder =
        !tracked.wasMovingStep &&
        t < 0.96 &&
        Math.hypot(tracked.currX - tracked.interpStartX, tracked.currZ - tracked.interpStartZ) > 0.04;
      tracked.isMoving = (tracked.wasMovingStep && rawT < NPC_WALK_GRACE_T) || settlingRemainder || frameMoved;

      if (tracked.isMoving) {
        const dx = tracked.wasMovingStep
          ? tracked.currX - tracked.prevX
          : tracked.currX - tracked.interpStartX;
        const dz = tracked.wasMovingStep
          ? tracked.currZ - tracked.prevZ
          : tracked.currZ - tracked.interpStartZ;
        if (dx !== 0 || dz !== 0) {
          tracked.targetYaw = Math.atan2(dx, dz);
        }
      } else {
        tracked.targetYaw = osrsFacingToYaw(tracked.state.facing);
      }
      tracked.currentYaw = lerpAngle(tracked.currentYaw, tracked.targetYaw, 1 - Math.exp(-14 * clampedDt));

      let slot = this.visibleSlotPool[visCount];
      if (!slot) {
        slot = { tracked, distSq };
        this.visibleSlotPool[visCount] = slot;
      } else {
        slot.tracked = tracked;
        slot.distSq = distSq;
      }
      this.visibleListBuf[visCount] = slot;
      visCount++;
    }

    this.visibleListBuf.length = visCount;
    this.visibleListBuf.sort(compareVisibleNpcs);
    this.visibleCount = visCount;

    let shadowCastersUsed = 0;

    for (let i = 0; i < visCount; i++) {
      const entry = this.visibleListBuf[i];
      const tracked = entry.tracked;
      const wantRigged = i < MAX_RIGGED_NPCS;
      const isDuck = isSwimmingDuckNpc(tracked.archetype.typeId, tracked.resolvedModelId);
      const noShadow = isTranslucentNpc(tracked.archetype.typeId, tracked.resolvedModelId) || isDuck;
      const wantCastShadow =
        this.shadowsEnabled &&
        !noShadow &&
        entry.distSq <= NPC_SHADOW_DIST_SQ &&
        shadowCastersUsed < MAX_SHADOW_CASTING_NPCS;
      if (wantCastShadow) {
        shadowCastersUsed++;
      }

      // Mount or swap model (e.g. sheep_woolly <-> sheep_sheared OR LOD switch OR fallback -> loaded GLB)
      const latestAsset = this.assets.getNpcModelSync(tracked.resolvedModelId);
      const canUpgradeRig = wantRigged && !tracked.isRigged && latestAsset?.source !== null;
      const canUpgradeFallback = tracked.mountedIsFallback && latestAsset !== null && !latestAsset.isFallback;
      const shouldDemoteRig = !wantRigged && tracked.isRigged;
      if (
        !tracked.container ||
        tracked.mountedModelId !== tracked.resolvedModelId ||
        canUpgradeRig ||
        canUpgradeFallback ||
        shouldDemoteRig
      ) {
        this.mountNpcVisual(tracked, wantRigged, wantCastShadow);
      }

      if (tracked.shadowCasting !== wantCastShadow) {
        this.applyNpcShadowFlags(tracked, wantCastShadow, this.shadowsEnabled);
      }

      tracked.visible = true;
      if (tracked.container) {
        tracked.container.visible = true;
        tracked.container.position.set(tracked.worldX, tracked.worldY, tracked.worldZ);
        if (tracked.modelRoot) {
          tracked.modelRoot.rotation.y = tracked.currentYaw;
        }
      }

      if (tracked.fader) {
        const clip = mapServerAnimToNpcClip(tracked.state.animId, tracked.isMoving, tracked.state.dead);
        this.playNpcClip(tracked, clip);
        tracked.fader.update(clampedDt);
      }
      this.applyNpcProceduralLife(tracked, clampedDt, this.animElapsedSec);
    }
  }

  public getTrackedNpcs(): IterableIterator<TrackedNpcVisual> {
    return this.npcs.values();
  }

  public getNpc(id: number): TrackedNpcVisual | undefined {
    return this.npcs.get(id);
  }

  public getVisibleCount(): number {
    return this.visibleCount;
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubAssets?.();
    for (const tracked of this.npcs.values()) {
      this.destroyNpcVisual(tracked);
    }
    this.npcs.clear();
    for (const mat of this.ownedVariantMats) {
      mat.destroy();
    }
    this.ownedVariantMats.clear();
    this.variantMatCache.clear();
    this.staticVariantMatCache.clear();
    if (this.duckRippleRes) {
      this.duckRippleRes.geometry.destroy(true);
      this.duckRippleRes.material.destroy();
      this.duckRippleRes = null;
    }
    this.visibleListBuf.length = 0;
    this.visibleSlotPool.length = 0;
  }
}
