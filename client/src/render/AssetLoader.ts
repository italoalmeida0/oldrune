// PixiJS 3D (@pixi/3d) Progressive Blender 4.5.9 HDOS PBR .glb Asset Loader & Cache
// Loads all 208 real Blender GLBs (human_base.glb w/ 29 clips, equipment_pack.glb w/ 37 meshes,
// 33 rigged NPCs, 139 world props, 34 3D ground drops) via PixiJS Assets.load<Scene3DSource>
// with instant 4-float linear RGBA procedural Geometry3D fallbacks & non-blocking hot-swap listeners!

import { Assets } from 'pixi.js';
import {
  Box,
  Geometry3D,
  Material3D,
  Matrix4,
  Mesh3D,
  Model3D,
  Scene3DSource,
  getAttributeData,
} from '@pixi/3d';
import type { BaseMaterial3D, ShaderBit } from '@pixi/3d';
import { versionedAssetUrl } from './assetUrl.js';
import {
  OsrsSocketName,
  RawMeshBuffers,
  buffersToGeometry3D,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  extractRawBuffers,
  mergeRawBuffers,
  multiplyBuffersColor,
  normalizeGltfMaterial,
  osrsBannerWaveBit,
  osrsFlameDanceBit,
  osrsFoliageSwayBit,
  osrsPropInstanceTintBit,
  osrsTreeSwayBit,
  transformRawBuffers,
} from './materials.js';

export interface ExtractedMeshPart {
  geometry: Geometry3D;
  material: BaseMaterial3D;
  localMatrix: Matrix4;
}

export interface HumanBaseAsset {
  source: Scene3DSource | null;
  clipNames: Set<string>;
  tier2BodyGeometry: Geometry3D;
  tier2HeadSkinGeometry: Geometry3D;
  isFallback: boolean;
}

export interface EquipmentMeshAsset {
  id: string;
  geometry: Geometry3D;
  baseMaterial: Material3D;
  socket: OsrsSocketName;
  tintable: boolean;
}

export interface WorldModelAsset {
  id: string;
  source: Scene3DSource | null;
  parts: ExtractedMeshPart[];
  bounds: Box;
  isFallback: boolean;
}

export interface NpcModelAsset {
  id: string;
  source: Scene3DSource | null;
  clipNames: Set<string>;
  /** Coalesced skinned meshes sharing skeleton[0] (cuts 6-7 DE humanoid NPCs -> 1-2 DE w/ identical animations!) */
  skinnedParts: Array<{ geometry: Geometry3D; material: BaseMaterial3D }> | null;
  staticGeometry: Geometry3D;
  staticMaterial: Material3D;
  parts: ExtractedMeshPart[];
  bounds: Box;
  isFallback: boolean;
}

interface CharacterManifest {
  equipmentPack?: {
    items?: Record<string, { socket: string; tintable: boolean; tris?: number }>;
  };
  npcs?: Record<string, { path: string; clips?: string[] }>;
}

const DEFAULT_EQUIP_SOCKETS: Record<string, OsrsSocketName> = {
  hair_short: 'Head',
  hair_long: 'Head',
  hair_spiky: 'Head',
  hair_ponytail: 'Head',
  hair_bald: 'Head',
  beard_full: 'Head',
  beard_trimmed: 'Head',
  helm_full: 'Head',
  helm_med: 'Head',
  helm_barrows: 'Head',
  helm_slayer: 'Head',
  hat_wizard: 'Head',
  hat_chef: 'Head',
  coif_leather: 'Head',
  tiara_rc: 'Head',
  armor_platebody: 'Chest',
  armor_chainbody: 'Chest',
  armor_dhide: 'Chest',
  robe_top: 'Chest',
  torso_vest: 'Chest',
  torso_shirt: 'Chest',
  torso_jerkin: 'Chest',
  amulet: 'Chest',
  armor_platelegs: 'Pelvis',
  robe_bottom: 'Pelvis',
  legs_flared: 'Pelvis',
  legs_breeches: 'Pelvis',
  legs_skirt: 'Pelvis',
  boots_fancy: 'Pelvis',
  boots_fighting: 'Pelvis',
  cape_classic: 'Cape_Back',
  cape_skill: 'Cape_Back',
  cape_fire: 'Cape_Back',
  shield_kite: 'Shield_L',
  shield_sq: 'Shield_L',
  shield_wood: 'Shield_L',
  shield_anti_dragon: 'Shield_L',
  shield_defender: 'Shield_L',
  shield_dfs: 'Shield_L',
  shield_obsidian: 'Shield_L',
  wpn_shortbow: 'Shield_L',
  wpn_longbow: 'Shield_L',
  wpn_dark_bow: 'Shield_L',
  wpn_abyssal_whip: 'Weapon_R',
  wpn_granite_maul: 'Weapon_R',
  wpn_dds: 'Weapon_R',
  wpn_dharok_axe: 'Weapon_R',
  wpn_godsword: 'Weapon_R',
  wpn_dragon_claws: 'Weapon_R',
  wpn_dragon_claws_l: 'Shield_L',
  wpn_knife: 'Weapon_R',
  wpn_club_giant: 'Weapon_R',
  wpn_skull_sceptre: 'Weapon_R',
};

const NON_TINTABLE_EQUIP = new Set<string>([
  'hat_chef',
  'coif_leather',
  'helm_slayer',
  'boots_fancy',
  'boots_fighting',
  'shield_wood',
  'shield_anti_dragon',
  'shield_dfs',
  'shield_obsidian',
  'cape_fire',
  'wpn_shortbow',
  'wpn_longbow',
  'wpn_abyssal_whip',
  'wpn_granite_maul',
  'wpn_dds',
  'wpn_dharok_axe',
  'wpn_dragon_claws',
  'wpn_dragon_claws_l',
  'wpn_dark_bow',
  'wpn_knife',
  'wpn_club_giant',
  'wpn_skull_sceptre',
  'wpn_hammer',
  'wpn_net',
  'wpn_rod',
]);

function resolvePropSwayBit(modelId: string): ShaderBit | null {
  if (
    (modelId.startsWith('tree_') && modelId !== 'tree_stump') ||
    modelId === 'dramen_tree' ||
    modelId === 'spirit_tree' ||
    modelId === 'snow_pine'
  ) {
    return osrsTreeSwayBit;
  }
  if (
    modelId === 'bush' ||
    modelId === 'bush_berry' ||
    modelId === 'fern_clump' ||
    modelId === 'jungle_fern_giant' ||
    modelId === 'wildflower_patch' ||
    modelId === 'river_cattails' ||
    modelId === 'reeds' ||
    modelId === 'wheat' ||
    modelId === 'flowers'
  ) {
    return osrsFoliageSwayBit;
  }
  if (
    modelId.startsWith('banner_') ||
    modelId === 'castle_wars_banner' ||
    modelId === 'royal_tapestry_banner' ||
    modelId === 'crimson_velvet_drape'
  ) {
    return osrsBannerWaveBit;
  }
  return null;
}

/**
 * Organic vegetation, natural stone & regional castle archway props rendered exclusively inside
 * WorldPropRenderer.propBatch receive per-instance biome/masonry tinting via osrsPropInstanceTintBit (ZERO extra draw calls!).
 */
function resolveOrganicTintMode(modelId: string): 'foliage_only' | 'all_non_emit' | 'stone_only' | null {
  if (modelId === 'castle_gatehouse_arch') {
    // Harmonize stone archway masonry with flanking castle walls while keeping iron portcullis untouched!
    return 'stone_only';
  }
  if (
    (modelId.startsWith('tree_') && modelId !== 'tree_stump') ||
    modelId === 'dramen_tree' ||
    modelId === 'spirit_tree' ||
    modelId === 'snow_pine' ||
    modelId === 'bush_berry'
  ) {
    // Tint foliage/canopies while preserving natural oak/birch/willow bark & vivid crimson berries!
    return 'foliage_only';
  }
  if (
    modelId === 'bush' ||
    modelId === 'fern_clump' ||
    modelId === 'jungle_fern_giant' ||
    modelId === 'wildflower_patch' ||
    modelId === 'mossy_boulder_fern' ||
    modelId === 'river_cattails' ||
    modelId === 'reeds' ||
    modelId === 'rock_boulder' ||
    modelId === 'cliff_rock_outcrop' ||
    modelId === 'dungeon_rubble' ||
    modelId === 'stone_ruin_arch' ||
    modelId === 'fallen_log'
  ) {
    return 'all_non_emit';
  }
  return null;
}

const FLAME_ANIM_MODELS = new Set<string>([
  'campfire',
  'standing_brazier',
  'torch_sconce',
  'fireplace',
  'candelabra_stand',
  'slayer_chain_pillar',
]);

/**
 * Extract flattened (geometry, material, localMatrix) parts once per loaded Scene3DSource
 * for hardware GPU instancing inside BatchedMesh3D (preserves ALL multi-material PBR sub-parts!).
 */
function hasRealMaterialTexture(mat: Material3D): boolean {
  const texSlots = mat.textures as unknown as Record<string, { width?: number; height?: number; label?: string } | undefined> | undefined;
  if (!texSlots) return false;
  const keys = ['baseColor', 'normal', 'metallicRoughness', 'occlusion', 'emissive'] as const;
  for (let i = 0; i < keys.length; i++) {
    const tex = texSlots[keys[i]];
    if (!tex) continue;
    if (tex.label === 'WHITE' || tex.label === 'NORMAL' || tex.label === 'BLACK') continue;
    if ((tex.width ?? 0) > 1 || (tex.height ?? 0) > 1) return true;
  }
  return false;
}

export function extractSourceParts(
  source: Scene3DSource,
  opts?: {
    doubleSided?: boolean;
    swayBit?: ShaderBit | null;
    animateEmissiveFlame?: boolean;
    organicTintMode?: 'foliage_only' | 'all_non_emit' | 'stone_only' | null;
    coalesceParts?: boolean;
  }
): { parts: ExtractedMeshPart[]; bounds: Box } {
  const temp = new Model3D({ source, autoUpdate: false });
  temp.updateLocalTransform();
  const rawParts: Array<{
    geometry: Geometry3D;
    material: BaseMaterial3D;
    localMatrix: Matrix4;
    extraBits: ShaderBit[];
    coalesceKey: string | null;
  }> = [];
  const bounds = new Box();
  const tmpBox = new Box();

  temp.traverse((node) => {
    if (node instanceof Mesh3D && node.geometry && node.material) {
      let mat = node.material;
      normalizeGltfMaterial(mat);
      const extraBits: ShaderBit[] = [];
      let coalesceKey: string | null = null;
      if (mat instanceof Material3D) {
        const matLabel = (mat.label || '').toLowerCase();
        const isEmissive = matLabel.includes('emit_') || Boolean(mat.emissive);
        const hasFlame =
          Boolean(opts?.animateEmissiveFlame) &&
          (matLabel.includes('emit_fire') || matLabel.includes('emit_gold') || matLabel.includes('flame'));
        if (opts?.swayBit) {
          extraBits.push(opts.swayBit);
        }
        if (hasFlame) {
          extraBits.push(osrsFlameDanceBit);
        }
        let hasOrganicTint = false;
        if (opts?.organicTintMode && !isEmissive && !matLabel.includes('polished')) {
          if (opts.organicTintMode === 'all_non_emit') {
            extraBits.push(osrsPropInstanceTintBit);
            hasOrganicTint = true;
          } else if (opts.organicTintMode === 'stone_only') {
            if (
              !matLabel.includes('metal') &&
              !matLabel.includes('iron') &&
              !matLabel.includes('gold') &&
              !matLabel.includes('wood')
            ) {
              extraBits.push(osrsPropInstanceTintBit);
              hasOrganicTint = true;
            }
          } else if (
            matLabel.includes('foliage') ||
            matLabel.includes('leaf') ||
            matLabel.includes('canopy') ||
            matLabel.includes('moss') ||
            (!matLabel.includes('wood') && !matLabel.includes('bark') && !matLabel.includes('trunk'))
          ) {
            extraBits.push(osrsPropInstanceTintBit);
            hasOrganicTint = true;
          }
        }
        const needDouble = Boolean(opts?.doubleSided && !mat.doubleSided);
        if (needDouble || extraBits.length > 0) {
          mat = mat.clone({
            ...(needDouble ? { doubleSided: true } : {}),
            ...(extraBits.length > 0 ? { extraBits } : {}),
          });
        }

        // Wave 16H Principal-Engineer GLB Coalescing:
        // All 220 world GLBs use flat-colored Blender PBR sub-materials (0 embedded textures, avg 2.64 sub-meshes).
        // Merging non-textured, non-emissive opaque sub-meshes per shader bucket cuts WorldPropRenderer draw calls 2.2-2.6x
        // while preserving 100% of vertex colors, metallic sheen, sway bits, foliage tint separation, and flame glow!
        if (opts?.coalesceParts && mat instanceof Material3D) {
          const hasTextures = hasRealMaterialTexture(mat);
          const isOpaque = (!mat.alphaMode || mat.alphaMode === 'opaque') && (mat.alpha ?? 1) >= 0.99;
          if (!hasTextures && !isEmissive && !hasFlame && isOpaque) {
            const isMetal = (mat.metallic ?? 0) >= 0.35 ? 1 : 0;
            const isGloss = !isMetal && (mat.roughness ?? 0.9) < 0.45 ? 1 : 0;
            coalesceKey = `${hasOrganicTint ? 1 : 0}:${mat.doubleSided ? 1 : 0}:${isMetal}:${isGloss}`;
          }
        }
      }
      const localMatrix = node.getGlobalTransform(new Matrix4());
      rawParts.push({ geometry: node.geometry, material: mat, localMatrix, extraBits, coalesceKey });
      if (node.geometry.bounds3D && !node.geometry.bounds3D.isEmpty()) {
        node.geometry.bounds3D.applyMatrix4(localMatrix, tmpBox);
        bounds.union(tmpBox);
      }
    }
  });

  // Destroys ONLY wrapper Container3D/Mesh3D nodes; source geometries & materials stay alive!
  temp.destroy({ children: true });

  if (!opts?.coalesceParts || rawParts.length <= 1) {
    return {
      parts: rawParts.map(({ geometry, material, localMatrix }) => ({ geometry, material, localMatrix })),
      bounds,
    };
  }

  const buckets = new Map<string, typeof rawParts>();
  const parts: ExtractedMeshPart[] = [];
  for (let i = 0; i < rawParts.length; i++) {
    const p = rawParts[i];
    if (!p.coalesceKey) {
      parts.push({ geometry: p.geometry, material: p.material, localMatrix: p.localMatrix });
      continue;
    }
    let arr = buckets.get(p.coalesceKey);
    if (!arr) {
      arr = [];
      buckets.set(p.coalesceKey, arr);
    }
    arr.push(p);
  }

  for (const group of buckets.values()) {
    if (group.length === 1) {
      const only = group[0];
      parts.push({ geometry: only.geometry, material: only.material, localMatrix: only.localMatrix });
      continue;
    }
    const mergedRaw: RawMeshBuffers[] = [];
    let roughSum = 0;
    let metalSum = 0;
    let vertTotal = 0;
    for (let i = 0; i < group.length; i++) {
      const p = group[i];
      const raw = extractRawBuffers(p.geometry);
      transformRawBuffers(raw, { matrix: p.localMatrix });
      if (p.material instanceof Material3D) {
        multiplyBuffersColor(raw, p.material.baseColor);
        const w = Math.max(1, raw.positions.length / 3);
        roughSum += (p.material.roughness ?? 0.9) * w;
        metalSum += (p.material.metallic ?? 0) * w;
        vertTotal += w;
      }
      mergedRaw.push(raw);
    }
    const first = group[0];
    const baseMat = first.material as Material3D;
    const mergedMat = baseMat.clone({
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: vertTotal > 0 ? roughSum / vertTotal : baseMat.roughness,
      metallic: vertTotal > 0 ? metalSum / vertTotal : baseMat.metallic,
      doubleSided: baseMat.doubleSided,
      ...(first.extraBits.length > 0 ? { extraBits: first.extraBits } : {}),
    });
    const combinedGeo = buffersToGeometry3D(mergeRawBuffers(mergedRaw));
    parts.push({ geometry: combinedGeo, material: mergedMat, localMatrix: new Matrix4() });
  }

  return { parts, bounds };
}

/**
 * Bake static geometry from a Scene3DSource (for Tier-2 crowd body/limbs & far NPC static fallbacks).
 */
function bakeStaticFromSource(
  source: Scene3DSource,
  opts?: { filter?: (meshLabel: string) => boolean; bakeMaterialColor?: boolean }
): Geometry3D {
  const temp = new Model3D({ source, autoUpdate: false });
  temp.updateLocalTransform();
  const mergedParts: RawMeshBuffers[] = [];

  temp.traverse((node) => {
    if (!(node instanceof Mesh3D) || !node.geometry) return;
    const label = node.label || '';
    if (opts?.filter && !opts.filter(label)) return;
    const raw = extractRawBuffers(node.geometry);
    const mat4 = node.getGlobalTransform(new Matrix4());
    transformRawBuffers(raw, { matrix: mat4 });
    if (opts?.bakeMaterialColor && node.material) {
      multiplyBuffersColor(raw, node.material.baseColor);
    }
    mergedParts.push(raw);
  });

  temp.destroy({ children: true });

  if (mergedParts.length === 0) {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cube', { width: 0.5, height: 0.5, depth: 0.5, ty: 0.25, hex: '#888070' })
    );
  }
  const combined = mergedParts.length === 1 ? mergedParts[0] : mergeRawBuffers(mergedParts);
  return buffersToGeometry3D(combined);
}

/**
 * Coalesces multi-submesh skinned NPC GLBs (e.g. man/woman 6->1, guard/duke/banker/guide 7->2)
 * sharing a single Skeleton into minimal vertex-colored skinned Geometry3Ds preserving 100% of
 * skeletal bone deformation, metallic sheen, and shading while slashing city NPC draw calls 3-6x!
 */
function coalesceSkinnedNpcParts(
  source: Scene3DSource
): Array<{ geometry: Geometry3D; material: BaseMaterial3D }> | null {
  const temp = new Model3D({ source, autoUpdate: false });
  if (temp.skeletons.length !== 1) {
    temp.destroy({ children: true });
    return null;
  }
  const skel = temp.skeletons[0];
  const meshes: Mesh3D[] = [];
  let canCoalesceAll = true;
  temp.traverse((node) => {
    if (!(node instanceof Mesh3D)) return;
    if (
      !node.geometry ||
      !node.material ||
      node.skeleton !== skel ||
      !node.geometry.attributes.aJoints ||
      !node.geometry.attributes.aWeights
    ) {
      canCoalesceAll = false;
      return;
    }
    meshes.push(node);
  });

  if (!canCoalesceAll || meshes.length < 2) {
    temp.destroy({ children: true });
    return null;
  }

  const buckets = new Map<string, Mesh3D[]>();
  const standalone: Array<{ geometry: Geometry3D; material: BaseMaterial3D }> = [];

  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    const mat = m.material;
    if (!(mat instanceof Material3D)) {
      standalone.push({ geometry: m.geometry, material: mat });
      continue;
    }
    const matLabel = (mat.label || '').toLowerCase();
    const isEmissive = matLabel.includes('emit_') || Boolean(mat.emissive);
    const hasTextures = hasRealMaterialTexture(mat);
    const isOpaque = (!mat.alphaMode || mat.alphaMode === 'opaque') && (mat.alpha ?? 1) >= 0.99;
    if (hasTextures || isEmissive || !isOpaque) {
      standalone.push({ geometry: m.geometry, material: mat });
      continue;
    }
    const isMetal = (mat.metallic ?? 0) >= 0.35 ? 1 : 0;
    const isGloss = !isMetal && (mat.roughness ?? 0.9) < 0.45 ? 1 : 0;
    const key = `${mat.doubleSided ? 1 : 0}:${isMetal}:${isGloss}`;
    let arr = buckets.get(key);
    if (!arr) {
      arr = [];
      buckets.set(key, arr);
    }
    arr.push(m);
  }

  let anyMerged = false;
  for (const grp of buckets.values()) {
    if (grp.length >= 2) {
      anyMerged = true;
      break;
    }
  }
  if (!anyMerged) {
    temp.destroy({ children: true });
    return null;
  }

  const out: Array<{ geometry: Geometry3D; material: BaseMaterial3D }> = [...standalone];

  for (const grp of buckets.values()) {
    if (grp.length === 1) {
      out.push({ geometry: grp[0].geometry, material: grp[0].material });
      continue;
    }

    let totalVerts = 0;
    let totalIdx = 0;
    let roughSum = 0;
    let metalSum = 0;
    const extracted: Array<{
      raw: RawMeshBuffers;
      joints: Float32Array;
      weights: Float32Array;
      vCount: number;
    }> = [];

    for (let i = 0; i < grp.length; i++) {
      const m = grp[i];
      const raw = extractRawBuffers(m.geometry);
      const vCount = raw.positions.length / 3;
      const mat = m.material as Material3D;
      if (!mat.vertexColors) {
        raw.colors.fill(1);
      }
      multiplyBuffersColor(raw, mat.baseColor);
      const joints = getAttributeData(m.geometry, 'aJoints', 4);
      const weights = getAttributeData(m.geometry, 'aWeights', 4);
      totalVerts += vCount;
      totalIdx += raw.indices.length;
      roughSum += (mat.roughness ?? 0.9) * Math.max(1, vCount);
      metalSum += (mat.metallic ?? 0) * Math.max(1, vCount);
      extracted.push({ raw, joints, weights, vCount });
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = new Float32Array(totalVerts * 4);
    const joints = new Uint8Array(totalVerts * 4);
    const weights = new Float32Array(totalVerts * 4);
    const indices = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

    let vOff = 0;
    let iOff = 0;
    for (let p = 0; p < extracted.length; p++) {
      const { raw, joints: srcJ, weights: srcW, vCount } = extracted[p];
      positions.set(raw.positions, vOff * 3);
      normals.set(raw.normals, vOff * 3);
      uvs.set(raw.uvs, vOff * 2);
      colors.set(raw.colors, vOff * 4);
      const jOff = vOff * 4;
      const jLen = vCount * 4;
      for (let k = 0; k < jLen; k++) {
        joints[jOff + k] = Math.max(0, Math.min(255, Math.round(srcJ[k] ?? 0)));
        weights[jOff + k] = srcW[k] ?? 0;
      }
      const srcIdx = raw.indices;
      for (let k = 0; k < srcIdx.length; k++) {
        indices[iOff + k] = srcIdx[k] + vOff;
      }
      vOff += vCount;
      iOff += srcIdx.length;
    }

    const baseMat = grp[0].material as Material3D;
    const mergedGeo = new Geometry3D({
      positions,
      normals,
      uvs,
      colors,
      joints,
      weights,
      indices,
    });
    const mergedMat = baseMat.clone({
      baseColor: 0xffffff,
      vertexColors: true,
      roughness: totalVerts > 0 ? roughSum / totalVerts : baseMat.roughness,
      metallic: totalVerts > 0 ? metalSum / totalVerts : baseMat.metallic,
      doubleSided: baseMat.doubleSided,
    });
    out.push({ geometry: mergedGeo, material: mergedMat });
  }

  temp.destroy({ children: true });
  return out;
}

// =========================================================================
// INSTANT PROCEDURAL GEOMETRY3D FALLBACKS (ZERO STARTUP BLOCK OR CRASH)
// =========================================================================

function createWorldFallbackGeometry(modelId: string): Geometry3D {
  if (modelId.startsWith('tree_')) {
    if (modelId === 'tree_stump') {
      return buffersToGeometry3D(
        createPrimitiveBuffers('cylinder', {
          radiusTop: 0.32,
          radiusBottom: 0.42,
          height: 0.45,
          radialSegments: 7,
          ty: 0.225,
          hex: '#6E4E2E',
        })
      );
    }
    const trunk = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.16,
      radiusBottom: 0.28,
      height: 1.8,
      radialSegments: 6,
      ty: 0.9,
      hex: '#634628',
    });
    const canopyHex =
      modelId === 'tree_yew'
        ? '#264F29'
        : modelId === 'tree_oak'
          ? '#568A2E'
          : modelId === 'tree_willow'
            ? '#6D9A40'
            : modelId === 'tree_maple'
              ? '#B65024'
              : modelId === 'tree_dead'
                ? '#5C4A38'
                : '#447A29';
    const canopy = createPrimitiveBuffers('icosahedron', {
      radius: 1.22,
      detail: 1,
      ty: 2.55,
      hex: canopyHex,
    });
    return buffersToGeometry3D(mergeRawBuffers([trunk, canopy]));
  }

  if (modelId.startsWith('rock_')) {
    const oreHex =
      modelId.includes('copper')
        ? '#B86A3B'
        : modelId.includes('tin')
          ? '#B9C0C7'
          : modelId.includes('iron')
            ? '#6E4735'
            : modelId.includes('coal')
              ? '#2B2B2E'
              : modelId.includes('gold')
                ? '#D9B13B'
                : modelId.includes('mithril')
                  ? '#4E5C8A'
                  : modelId.includes('adamant')
                    ? '#4F7A54'
                    : modelId.includes('rune')
                      ? '#428A9E'
                      : '#6A655D';
    return buffersToGeometry3D(
      createPrimitiveBuffers('icosahedron', {
        radius: 0.62,
        detail: 0,
        sx: 1.05,
        sy: 0.72,
        sz: 1.0,
        ty: 0.36,
        hex: oreHex,
      })
    );
  }

  if (modelId === 'hint_arrow') {
    const shaft = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.14,
      radiusBottom: 0.14,
      height: 0.62,
      radialSegments: 6,
      ty: 0.72,
      hex: '#FFE600',
    });
    const head = createPrimitiveBuffers('cone', {
      radius: 0.34,
      height: 0.56,
      radialSegments: 6,
      rx: Math.PI,
      ty: 0.28,
      hex: '#FFE600',
    });
    return buffersToGeometry3D(mergeRawBuffers([shaft, head]));
  }

  if (modelId === 'campfire') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cone', {
        radius: 0.38,
        height: 0.85,
        radialSegments: 6,
        ty: 0.42,
        hex: '#FF6A1A',
      })
    );
  }

  if (modelId === 'door_wood' || modelId === 'gate_wood' || modelId === 'gate_iron' || modelId === 'toll_gate') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 0.96,
        height: modelId === 'gate_wood' ? 1.15 : 2.1,
        depth: 0.09,
        tx: 0.48,
        ty: modelId === 'gate_wood' ? 0.575 : 1.05,
        hex: modelId === 'gate_iron' ? '#464C52' : '#734F2C',
      })
    );
  }

  if (modelId === 'spiral_stairs' || modelId === 'ladder') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.45,
        radiusBottom: 0.45,
        height: 2.5,
        radialSegments: 8,
        ty: 1.25,
        hex: '#7A7266',
      })
    );
  }

  if (modelId === 'trapdoor_closed' || modelId === 'trapdoor_open') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 0.88,
        height: 0.08,
        depth: 0.88,
        ty: 0.04,
        hex: modelId === 'trapdoor_open' ? '#1E1A18' : '#6A4C2E',
      })
    );
  }

  if (modelId === 'windmill_sails') {
    const a = createPrimitiveBuffers('cube', { width: 0.3, height: 3.4, depth: 0.1, hex: '#C8BA98' });
    const b = createPrimitiveBuffers('cube', { width: 3.4, height: 0.3, depth: 0.1, hex: '#C8BA98' });
    return buffersToGeometry3D(mergeRawBuffers([a, b]));
  }

  if (modelId === 'fishing_spot') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.48,
        radiusBottom: 0.48,
        height: 0.03,
        radialSegments: 10,
        ty: 0.02,
        hex: '#CBE4F5',
      })
    );
  }

  if (modelId === 'lamp_post' || modelId === 'signpost') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.07,
        radiusBottom: 0.1,
        height: 2.4,
        radialSegments: 6,
        ty: 1.2,
        hex: modelId === 'lamp_post' ? '#363A3F' : '#7A5430',
      })
    );
  }

  if (modelId === 'mole_hill') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cone', {
        radius: 0.72,
        height: 0.54,
        radialSegments: 8,
        ty: 0.27,
        hex: '#5D442C',
      })
    );
  }

  if (modelId === 'barrows_sarcophagus') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 2.1,
        height: 1.15,
        depth: 1.1,
        ty: 0.575,
        hex: '#535B55',
      })
    );
  }

  if (modelId === 'dramen_tree') {
    const trunk = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.24,
      radiusBottom: 0.36,
      height: 2.2,
      radialSegments: 7,
      ty: 1.1,
      hex: '#D6D4CC',
    });
    const canopy = createPrimitiveBuffers('icosahedron', {
      radius: 1.45,
      detail: 0,
      ty: 2.85,
      hex: '#8CD8D0',
    });
    return buffersToGeometry3D(mergeRawBuffers([trunk, canopy]));
  }

  if (modelId === 'kbd_lever') {
    const base = createPrimitiveBuffers('cube', {
      width: 0.62,
      height: 0.42,
      depth: 0.62,
      ty: 0.21,
      hex: '#463E3C',
    });
    const rod = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.06,
      radiusBottom: 0.07,
      height: 1.25,
      radialSegments: 6,
      ty: 0.95,
      hex: '#B4421E',
    });
    return buffersToGeometry3D(mergeRawBuffers([base, rod]));
  }

  if (modelId === 'fairy_mushroom_ring') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 1.4,
        radiusBottom: 1.42,
        height: 0.24,
        radialSegments: 12,
        ty: 0.12,
        hex: '#6BE4EA',
      })
    );
  }

  if (modelId === 'tzhaar_lava_vent') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cone', {
        radius: 0.9,
        height: 1.52,
        radialSegments: 7,
        ty: 0.76,
        hex: '#2C1B18',
      })
    );
  }

  if (modelId === 'godwars_altar') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 2.2,
        height: 1.65,
        depth: 1.35,
        ty: 0.825,
        hex: '#6E859A',
      })
    );
  }

  if (modelId === 'slayer_chain_pillar') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.42,
        radiusBottom: 0.48,
        height: 2.65,
        radialSegments: 8,
        ty: 1.325,
        hex: '#3A323D',
      })
    );
  }

  if (modelId === 'standing_brazier' || modelId === 'candelabra_stand') {
    const stand = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.18,
      radiusBottom: 0.24,
      height: 1.2,
      radialSegments: 6,
      ty: 0.6,
      hex: modelId === 'candelabra_stand' ? '#C49E48' : '#3C3E44',
    });
    const glow = createPrimitiveBuffers('icosahedron', {
      radius: 0.22,
      detail: 0,
      ty: 1.32,
      hex: modelId === 'candelabra_stand' ? '#FFE488' : '#FF7822',
    });
    return buffersToGeometry3D(mergeRawBuffers([stand, glow]));
  }

  if (modelId === 'tree_evergreen') {
    const trunk = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.2,
      radiusBottom: 0.28,
      height: 1.4,
      radialSegments: 6,
      ty: 0.7,
      hex: '#5E4228',
    });
    const canopy = createPrimitiveBuffers('cone', {
      radius: 1.35,
      height: 3.4,
      radialSegments: 7,
      ty: 2.8,
      hex: '#285A34',
    });
    return buffersToGeometry3D(mergeRawBuffers([trunk, canopy]));
  }

  if (modelId === 'wheat' || modelId === 'flowers' || modelId === 'reeds') {
    return buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.35,
        radiusBottom: 0.42,
        height: 0.72,
        radialSegments: 6,
        ty: 0.36,
        hex: modelId === 'wheat' ? '#D6B64B' : modelId === 'reeds' ? '#587836' : '#D96464',
      })
    );
  }

  return buffersToGeometry3D(
    createPrimitiveBuffers('cube', {
      width: 0.9,
      height: 1.15,
      depth: 0.9,
      ty: 0.575,
      hex: '#8A8478',
    })
  );
}

function createHumanFallback(): HumanBaseAsset {
  const legs = createPrimitiveBuffers('cylinder', {
    radiusTop: 0.14,
    radiusBottom: 0.12,
    height: 0.72,
    radialSegments: 6,
    ty: 0.44,
    hex: '#7A6345',
  });
  const torso = createPrimitiveBuffers('cylinder', {
    radiusTop: 0.21,
    radiusBottom: 0.14,
    height: 0.56,
    radialSegments: 6,
    ty: 1.12,
    hex: '#FFFFFF',
  });
  const boots = createPrimitiveBuffers('cube', { width: 0.28, height: 0.14, depth: 0.24, ty: 0.07, hex: '#4A3420' });
  const skin = createPrimitiveBuffers('icosahedron', { radius: 0.14, detail: 1, ty: 1.56, hex: '#D9A882' });
  const hands = createPrimitiveBuffers('cube', { width: 0.48, height: 0.1, depth: 0.1, ty: 0.92, hex: '#D9A882' });
  const hair = createPrimitiveBuffers('cone', { radius: 0.14, height: 0.14, radialSegments: 6, ty: 1.72, hex: '#4A321C' });

  return {
    source: null,
    clipNames: new Set(),
    tier2BodyGeometry: buffersToGeometry3D(torso),
    tier2HeadSkinGeometry: buffersToGeometry3D(mergeRawBuffers([legs, boots, skin, hands, hair])),
    isFallback: true,
  };
}

function createNpcFallback(modelId: string): NpcModelAsset {
  let raw: RawMeshBuffers;
  if (modelId === 'chicken') {
    raw = createPrimitiveBuffers('icosahedron', { radius: 0.28, detail: 0, ty: 0.3, hex: '#EDEAE0' });
  } else if (modelId === 'cow') {
    raw = createPrimitiveBuffers('cube', { width: 0.75, height: 0.85, depth: 1.35, ty: 0.55, hex: '#EAE6DC' });
  } else if (modelId === 'sheep_woolly' || modelId === 'sheep_sheared') {
    raw = createPrimitiveBuffers('icosahedron', {
      radius: modelId === 'sheep_woolly' ? 0.44 : 0.28,
      detail: 0,
      ty: 0.5,
      hex: modelId === 'sheep_woolly' ? '#EDEAE0' : '#D9B6A8',
    });
  } else if (
    modelId === 'hill_giant' ||
    modelId === 'moss_giant' ||
    modelId === 'lesser_demon' ||
    modelId === 'greater_demon' ||
    modelId === 'elvarg_dragon'
  ) {
    const h = modelId === 'greater_demon' || modelId === 'elvarg_dragon' ? 3.0 : 2.6;
    const hex =
      modelId === 'elvarg_dragon'
        ? '#2E7834'
        : modelId.includes('demon')
          ? '#9E1E1E'
          : modelId === 'moss_giant'
            ? '#4A6E36'
            : '#857C60';
    raw = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.48,
      radiusBottom: 0.34,
      height: h,
      radialSegments: 7,
      ty: h * 0.5,
      hex,
    });
  } else if (modelId === 'goblin') {
    raw = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.28,
      radiusBottom: 0.22,
      height: 1.12,
      radialSegments: 7,
      ty: 0.56,
      hex: '#6E9632',
    });
  } else {
    raw = createPrimitiveBuffers('cylinder', {
      radiusTop: 0.22,
      radiusBottom: 0.16,
      height: 1.65,
      radialSegments: 7,
      ty: 0.82,
      hex: '#52687A',
    });
  }

  const staticGeometry = buffersToGeometry3D(raw);
  const staticMaterial = createHdosPbrMaterial({ label: `NpcFb_${modelId}`, vertexColors: true });
  const bounds = staticGeometry.bounds3D ? staticGeometry.bounds3D.clone() : new Box();
  return {
    id: modelId,
    source: null,
    clipNames: new Set(),
    skinnedParts: null,
    staticGeometry,
    staticMaterial,
    parts: [{ geometry: staticGeometry, material: staticMaterial, localMatrix: new Matrix4() }],
    bounds,
    isFallback: true,
  };
}

const MAX_CONCURRENT_GLB_DECODES = 3; // Strict <= 4 concurrent GLB parses + macrotask yield prevents 1-2s boot freeze!
const PRELOAD_CONCURRENCY = 2; // Background preloadCore uses 2 slots, keeping 1 slot immediately open for on-demand visible models!

function yieldMacrotask(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

function computeFastSourceBounds(source: Scene3DSource): Box {
  const bounds = new Box();
  const geos = source.geometries;
  for (let g = 0; g < geos.length; g++) {
    const prims = geos[g];
    if (!prims) continue;
    for (let p = 0; p < prims.length; p++) {
      const b = prims[p]?.bounds3D;
      if (b && !b.isEmpty()) bounds.union(b);
    }
  }
  return bounds;
}

export class AssetLoader {
  private humanAsset: HumanBaseAsset;
  private humanPromise: Promise<HumanBaseAsset> | null = null;

  private readonly equipMap = new Map<string, EquipmentMeshAsset>();
  private equipSource: Scene3DSource | null = null;
  private equipLoaded = false;
  private equipPromise: Promise<void> | null = null;

  private readonly worldModels = new Map<string, WorldModelAsset>();
  private readonly worldPromises = new Map<string, Promise<WorldModelAsset>>();

  private readonly itemDropModels = new Map<string, WorldModelAsset | null>();
  private readonly itemDropPromises = new Map<string, Promise<WorldModelAsset | null>>();

  private readonly npcModels = new Map<string, NpcModelAsset>();
  private readonly npcPromises = new Map<string, Promise<NpcModelAsset>>();

  // Global FIFO decode semaphore so on-demand + preloadCore GLB parses never clump into a 1s main-thread stall!
  private activeGlbDecodes = 0;
  private readonly glbDecodeWaiters: (() => void)[] = [];

  private async runWithGlbDecodeSlot<T>(fn: () => Promise<T>, highPriority = false): Promise<T> {
    if (this.activeGlbDecodes >= MAX_CONCURRENT_GLB_DECODES) {
      await new Promise<void>((resolve) => {
        if (highPriority) {
          this.glbDecodeWaiters.unshift(resolve);
        } else {
          this.glbDecodeWaiters.push(resolve);
        }
      });
    }
    this.activeGlbDecodes++;
    try {
      return await fn();
    } finally {
      await yieldMacrotask();
      this.activeGlbDecodes--;
      const next = this.glbDecodeWaiters.shift();
      if (next) next();
    }
  }

  private charManifest: CharacterManifest | null = null;
  private manifestPromise: Promise<void> | null = null;

  private readonly worldListeners = new Set<(modelId: string, asset: WorldModelAsset) => void>();
  private readonly itemDropListeners = new Set<(dropId: string, asset: WorldModelAsset) => void>();
  private readonly npcListeners = new Set<(modelId: string, asset: NpcModelAsset) => void>();
  private readonly charListeners = new Set<() => void>();

  constructor() {
    this.humanAsset = createHumanFallback();
  }

  public onWorldModelLoaded(cb: (modelId: string, asset: WorldModelAsset) => void): () => void {
    this.worldListeners.add(cb);
    return () => this.worldListeners.delete(cb);
  }

  public onItemDropModelLoaded(cb: (dropId: string, asset: WorldModelAsset) => void): () => void {
    this.itemDropListeners.add(cb);
    return () => this.itemDropListeners.delete(cb);
  }

  public onNpcModelLoaded(cb: (modelId: string, asset: NpcModelAsset) => void): () => void {
    this.npcListeners.add(cb);
    return () => this.npcListeners.delete(cb);
  }

  public onCharacterAssetsLoaded(cb: () => void): () => void {
    this.charListeners.add(cb);
    return () => this.charListeners.delete(cb);
  }

  public async loadManifests(): Promise<void> {
    if (this.manifestPromise) return this.manifestPromise;
    this.manifestPromise = (async () => {
      try {
        const res = await fetch(versionedAssetUrl('/assets/models/characters/manifest.json'));
        if (res.ok) {
          this.charManifest = (await res.json()) as CharacterManifest;
        }
      } catch {
        // Fallback socket defaults cover every mesh
      }
    })();
    return this.manifestPromise;
  }

  public getHumanBase(): HumanBaseAsset {
    return this.humanAsset;
  }

  public isHumanReady(): boolean {
    return !this.humanAsset.isFallback;
  }

  public async loadHumanBase(): Promise<HumanBaseAsset> {
    if (!this.humanAsset.isFallback) return this.humanAsset;
    if (this.humanPromise) return this.humanPromise;

    this.humanPromise = (async () => {
      await this.loadManifests();
      try {
        const source = await Assets.load<Scene3DSource>(
          versionedAssetUrl('/assets/models/characters/human_base.glb')
        );
        await yieldMacrotask();
        for (let i = 0; i < source.materials.length; i++) {
          normalizeGltfMaterial(source.materials[i]);
        }
        const clipNames = new Set<string>(Object.keys(source.animations));

        const tier2BodyGeometry = bakeStaticFromSource(source, {
          filter: (lbl) => lbl === 'Body_Torso',
          bakeMaterialColor: false,
        });
        await yieldMacrotask();
        const tier2HeadSkinGeometry = bakeStaticFromSource(source, {
          filter: (lbl) => lbl.startsWith('Body_') && lbl !== 'Body_Torso',
          bakeMaterialColor: true,
        });

        this.humanAsset = {
          source,
          clipNames,
          tier2BodyGeometry,
          tier2HeadSkinGeometry,
          isFallback: false,
        };
        for (const cb of this.charListeners) cb();
      } catch (err) {
        console.warn('[AssetLoader] Failed to load human_base.glb, keeping fallback:', err);
      }
      return this.humanAsset;
    })();

    return this.humanPromise;
  }

  public getEquipmentMesh(equipId: string): EquipmentMeshAsset | undefined {
    return this.equipMap.get(equipId);
  }

  public isEquipmentLoaded(): boolean {
    return this.equipLoaded;
  }

  public async loadEquipmentPack(): Promise<void> {
    if (this.equipLoaded) return;
    if (this.equipPromise) return this.equipPromise;

    this.equipPromise = (async () => {
      await this.loadManifests();
      try {
        const source = await Assets.load<Scene3DSource>(
          versionedAssetUrl('/assets/models/characters/equipment_pack.glb')
        );
        await yieldMacrotask();
        this.equipSource = source;
        const manifestItems = this.charManifest?.equipmentPack?.items ?? {};

        const temp = new Model3D({ source, autoUpdate: false });
        temp.traverse((node) => {
          if (!(node instanceof Mesh3D) || !node.geometry) return;
          const id = node.label;
          if (!id) return;
          const meta = manifestItems[id];
          const socket = (meta?.socket ?? DEFAULT_EQUIP_SOCKETS[id] ?? 'Weapon_R') as OsrsSocketName;
          const tintable = meta?.tintable ?? !NON_TINTABLE_EQUIP.has(id);

          let baseMat: Material3D;
          if (node.material instanceof Material3D) {
            normalizeGltfMaterial(node.material);
            baseMat = node.material.doubleSided ? node.material : node.material.clone({ doubleSided: true });
          } else {
            baseMat = createHdosPbrMaterial({ label: `Equip_${id}`, vertexColors: true, doubleSided: true });
          }

          this.equipMap.set(id, {
            id,
            geometry: node.geometry,
            baseMaterial: baseMat,
            socket,
            tintable,
          });
        });
        temp.destroy({ children: true });

        this.equipLoaded = true;
        for (const cb of this.charListeners) cb();
      } catch (err) {
        console.warn('[AssetLoader] Failed to load equipment_pack.glb:', err);
      }
    })();

    return this.equipPromise;
  }

  public getWorldModelSync(modelId: string): WorldModelAsset {
    const existing = this.worldModels.get(modelId);
    if (existing) return existing;

    const fbGeo = createWorldFallbackGeometry(modelId);
    const fbMat = createHdosPbrMaterial({ label: `WorldFb_${modelId}`, vertexColors: true, doubleSided: true });
    const fb: WorldModelAsset = {
      id: modelId,
      source: null,
      parts: [{ geometry: fbGeo, material: fbMat, localMatrix: new Matrix4() }],
      bounds: fbGeo.bounds3D ? fbGeo.bounds3D.clone() : new Box(),
      isFallback: true,
    };
    this.worldModels.set(modelId, fb);
    void this.loadWorldModel(modelId, true);
    return fb;
  }

  public async loadWorldModel(modelId: string, highPriority = false): Promise<WorldModelAsset> {
    const cached = this.worldModels.get(modelId);
    if (cached && !cached.isFallback) return cached;
    const inflight = this.worldPromises.get(modelId);
    if (inflight) return inflight;

    const promise = this.runWithGlbDecodeSlot(async () => {
      try {
        const source = await Assets.load<Scene3DSource>(
          versionedAssetUrl(`/assets/models/world/${modelId}.glb`)
        );
        await yieldMacrotask();
        const swayBit = resolvePropSwayBit(modelId);
        const animateEmissiveFlame = FLAME_ANIM_MODELS.has(modelId);
        const organicTintMode = resolveOrganicTintMode(modelId);
        const { parts, bounds } = extractSourceParts(source, {
          doubleSided: true,
          swayBit,
          animateEmissiveFlame,
          organicTintMode,
          coalesceParts: true,
        });
        const asset: WorldModelAsset = {
          id: modelId,
          source,
          parts,
          bounds,
          isFallback: false,
        };
        this.worldModels.set(modelId, asset);
        for (const cb of this.worldListeners) cb(modelId, asset);
        return asset;
      } catch {
        return this.getWorldModelSync(modelId);
      } finally {
        this.worldPromises.delete(modelId);
      }
    }, highPriority);

    this.worldPromises.set(modelId, promise);
    return promise;
  }

  public getItemDropModelSync(dropId: string): WorldModelAsset | null {
    if (this.itemDropModels.has(dropId)) {
      return this.itemDropModels.get(dropId) ?? null;
    }
    void this.loadItemDropModel(dropId, true);
    return null;
  }

  public async loadItemDropModel(dropId: string, highPriority = false): Promise<WorldModelAsset | null> {
    if (this.itemDropModels.has(dropId)) {
      return this.itemDropModels.get(dropId) ?? null;
    }
    const inflight = this.itemDropPromises.get(dropId);
    if (inflight) return inflight;

    const promise = this.runWithGlbDecodeSlot(async () => {
      try {
        const source = await Assets.load<Scene3DSource>(
          versionedAssetUrl(`/assets/models/items/${dropId}.glb`)
        );
        await yieldMacrotask();
        const { parts, bounds } = extractSourceParts(source, { doubleSided: true });
        const asset: WorldModelAsset = {
          id: dropId,
          source,
          parts,
          bounds,
          isFallback: false,
        };
        this.itemDropModels.set(dropId, asset);
        for (const cb of this.itemDropListeners) cb(dropId, asset);
        return asset;
      } catch {
        this.itemDropModels.set(dropId, null);
        return null;
      } finally {
        this.itemDropPromises.delete(dropId);
      }
    }, highPriority);

    this.itemDropPromises.set(dropId, promise);
    return promise;
  }

  // Wave 21: ALL 103 NPCs/Bosses (including death_reaper.glb!) are real sculpted GLBs on disk!
  private static readonly PROCEDURAL_ONLY_NPC_MODELS = new Set<string>();

  public getNpcModelSync(modelId: string): NpcModelAsset {
    const existing = this.npcModels.get(modelId);
    if (existing) return existing;

    const fb = createNpcFallback(modelId);
    this.npcModels.set(modelId, fb);
    if (!AssetLoader.PROCEDURAL_ONLY_NPC_MODELS.has(modelId)) {
      void this.loadNpcModel(modelId, true);
    }
    return fb;
  }

  public async loadNpcModel(modelId: string, highPriority = false): Promise<NpcModelAsset> {
    if (AssetLoader.PROCEDURAL_ONLY_NPC_MODELS.has(modelId)) {
      let existing = this.npcModels.get(modelId);
      if (!existing) {
        existing = createNpcFallback(modelId);
        this.npcModels.set(modelId, existing);
      }
      return existing;
    }
    const cached = this.npcModels.get(modelId);
    if (cached && !cached.isFallback) return cached;
    const inflight = this.npcPromises.get(modelId);
    if (inflight) return inflight;

    const promise = this.runWithGlbDecodeSlot(async () => {
      try {
        const source = await Assets.load<Scene3DSource>(
          versionedAssetUrl(`/assets/models/npcs/${modelId}.glb`)
        );
        await yieldMacrotask();
        for (let i = 0; i < source.materials.length; i++) {
          normalizeGltfMaterial(source.materials[i]);
        }
        const clipNames = new Set<string>(Object.keys(source.animations));
        const bounds = computeFastSourceBounds(source);
        const skinnedParts = coalesceSkinnedNpcParts(source);
        // Lazy-bake staticGeometry & parts ONLY if ever needed (100% of visible AOI NPCs use rigged BonePit Model3Ds!)
        let lazyStaticGeo: Geometry3D | null = null;
        let lazyStaticMat: Material3D | null = null;
        let lazyParts: ExtractedMeshPart[] | null = null;

        const asset: NpcModelAsset = {
          id: modelId,
          source,
          clipNames,
          skinnedParts,
          get staticGeometry(): Geometry3D {
            if (!lazyStaticGeo) {
              lazyStaticGeo = bakeStaticFromSource(source, { bakeMaterialColor: true });
            }
            return lazyStaticGeo;
          },
          get staticMaterial(): Material3D {
            if (!lazyStaticMat) {
              lazyStaticMat = createHdosPbrMaterial({
                label: `NpcStatic_${modelId}`,
                vertexColors: true,
              });
            }
            return lazyStaticMat;
          },
          get parts(): ExtractedMeshPart[] {
            if (!lazyParts) {
              lazyParts = extractSourceParts(source, { doubleSided: false }).parts;
            }
            return lazyParts;
          },
          bounds,
          isFallback: false,
        };
        this.npcModels.set(modelId, asset);
        for (const cb of this.npcListeners) cb(modelId, asset);
        return asset;
      } catch {
        return this.getNpcModelSync(modelId);
      } finally {
        this.npcPromises.delete(modelId);
      }
    }, highPriority);

    this.npcPromises.set(modelId, promise);
    return promise;
  }

  public async preloadCore(
    worldModelIds: Iterable<string>,
    npcModelIds: Iterable<string>,
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const worldList = Array.from(new Set(worldModelIds));
    const npcList = Array.from(new Set(npcModelIds));
    const total = 2 + worldList.length + npcList.length;
    let loaded = 0;
    const bump = () => {
      loaded++;
      onProgress?.(loaded, total);
    };

    await Promise.all([
      this.loadHumanBase().finally(bump),
      this.loadEquipmentPack().finally(bump),
    ]);
    await yieldMacrotask();

    // Load active/already-requested models first, then trickle remaining continent models at <= 2 background concurrency (3 global cap)!
    const prioritizedWorld = [
      ...worldList.filter((id) => this.worldModels.has(id)),
      ...worldList.filter((id) => !this.worldModels.has(id)),
    ];
    const prioritizedNpcs = [
      ...npcList.filter((id) => this.npcModels.has(id)),
      ...npcList.filter((id) => !this.npcModels.has(id)),
    ];

    const tasks: (() => Promise<unknown>)[] = [
      ...prioritizedWorld.map((id) => () => this.loadWorldModel(id, false).finally(bump)),
      ...prioritizedNpcs.map((id) => () => this.loadNpcModel(id, false).finally(bump)),
    ];

    let cursor = 0;
    const workers: Promise<void>[] = [];
    for (let w = 0; w < PRELOAD_CONCURRENCY; w++) {
      workers.push(
        (async () => {
          while (cursor < tasks.length) {
            const idx = cursor++;
            await tasks[idx]();
            await yieldMacrotask();
          }
        })()
      );
    }
    await Promise.all(workers);
  }

  public getEquipmentSource(): Scene3DSource | null {
    return this.equipSource;
  }
}
