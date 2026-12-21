// PixiJS 3D (@pixi/3d) Authentic 2007 OSRS 3D Ground Item Renderer
// Renders all 34 dedicated sculpted Blender HDOS ground-drop .glbs, reward_casket_beginner -> clue_casket.glb,
// scaled equipment_pack.glb weapons/armor, and 9 procedural 4-float LINEAR RGBA fallback shapes!
// Preserves MAX_VISIBLE_GROUND_ITEMS = 96 cap (closest + qty priority) & zero-churn sharedMatCache!

import { Container3D, Geometry3D, Material3D, Mesh3D, Quaternion, Vector3 } from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';
import {
  GroundItemState,
  ItemDef,
  METAL_TIER_COLORS,
  Plane,
  WorldMapData,
  getItem,
  getItemByNumericId,
  getTileHeight,
} from '../../../shared/index.js';
import { AssetLoader, WorldModelAsset } from './AssetLoader.js';
import {
  buffersToGeometry3D,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  hexToRgbNumber,
} from './materials.js';

type GroundGeoKind = 'coins' | 'bones' | 'logs' | 'ore' | 'bar' | 'rune' | 'potion' | 'note' | 'pouch';

const MAX_VISIBLE_GROUND_ITEMS = 96;
const TINTABLE_DROP_MODELS = new Set<string>(['bar_ingot_drop', 'full_helm_drop', 'platebody_drop']);

const _partPos = new Vector3();
const _partQuat = new Quaternion();
const _partScale = new Vector3();

interface GroundItemScoreSlot {
  item: GroundItemState;
  score: number;
}

function compareGroundItemScores(a: GroundItemScoreSlot, b: GroundItemScoreSlot): number {
  return a.score - b.score;
}

function resolveItemTintHex(g: GroundItemState, item: ItemDef | undefined): string {
  return g.noted
    ? '#E0CFA6'
    : item?.colorHex ?? (item ? METAL_TIER_COLORS[item.metalTier] : undefined) ?? '#D4B472';
}

/** Map an item + noted state to a dedicated HDOS 3D ground-drop `.glb` in `public/assets/models/items/` */
function resolveItemDropModelId(item: ItemDef | undefined, noted: boolean): string | null {
  if (noted) return 'bank_note_drop';
  if (!item) return null;
  const id = item.id;
  if (id === 'coins') return 'coins_pile';
  if (id === 'dragon_bones') return 'dragon_bones_drop';
  if (id.includes('bones')) return 'bones_drop';
  if (id.includes('logs')) return 'logs_drop';
  if (id.includes('_ore') || id === 'coal' || id === 'clay' || id === 'rune_essence') return 'ore_chunk_drop';
  if (id.includes('_bar')) return 'bar_ingot_drop';
  if (id.endsWith('_rune')) return 'rune_stone_drop';
  if (item.potionEffect || id === 'vial' || id.includes('dye') || id.includes('wine') || id === 'stew') {
    return 'potion_vial_drop';
  }
  if (id === 'clue_scroll_beginner') return 'bank_note_drop';
  if (id.includes('lobster')) return 'fish_lobster_drop';
  if (id.includes('shrimp') || id.includes('anchov')) return 'fish_shrimp_drop';
  if (id === 'pot' || id === 'pot_of_flour') return 'pot_drop';
  if (id === 'bucket' || id.startsWith('bucket_of_')) return 'bucket_drop';
  if (id === 'shears') return 'shears_drop';
  if (id === 'egg') return 'egg_drop';
  if (id === 'bread') return 'bread_drop';
  if (id.includes('cake') || id.includes('pie') || id.includes('pizza')) return 'cake_drop';
  if (
    id.includes('sapphire') ||
    id.includes('emerald') ||
    id.includes('ruby') ||
    id.includes('diamond')
  ) {
    return 'gem_cut_drop';
  }
  if (id === 'cowhide' || id === 'leather') return 'cowhide_drop';
  if (id === 'wool' || id === 'ball_of_wool') return 'wool_drop';
  if (id === 'feather') return 'feather_drop';
  if (id.includes('arrow')) return 'arrow_bundle_drop';
  if (id === 'birds_nest') return 'birds_nest_drop';
  if (id === 'tinderbox') return 'tinderbox_drop';
  if (id === 'dragon_scimitar') return 'dragon_scimitar_drop';
  if (id === 'dragon_dagger') return 'dragon_dagger_drop';
  if (id === 'rune_scimitar' || id === 'silverlight') return 'rune_scimitar_drop';
  if (id === 'rune_2h_sword') return 'rune_2h_drop';
  if (id === 'rune_kiteshield') return 'rune_kiteshield_drop';
  if (id === 'anti_dragon_shield') return 'anti_dragon_shield_drop';
  if (item.equipMeshId === 'helm_full' || item.equipMeshId === 'helm_med') return 'full_helm_drop';
  if (
    item.equipMeshId === 'armor_platebody' ||
    item.equipMeshId === 'armor_chainbody' ||
    item.equipMeshId === 'body_plate'
  ) {
    return 'platebody_drop';
  }
  if (item.equipMeshId === 'hat_wizard') return 'wizard_hat_drop';
  if (item.equipMeshId === 'cape_classic') return 'cape_drop';
  return null;
}

export interface TrackedGroundItemVisual {
  state: GroundItemState;
  itemDef: ItemDef | undefined;
  dropModelId: string | null;
  worldX: number;
  worldY: number;
  worldZ: number;
  mesh: Container3D;
  lastSeenTick: number;
}

export class GroundItemRenderer {
  public readonly group = new Container3D({ label: 'HDOS_GroundItems' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly items = new Map<number, TrackedGroundItemVisual>();
  private readonly sharedGeos: Record<GroundGeoKind, Geometry3D>;
  private readonly sharedMatCache = new Map<string, BaseMaterial3D | BaseMaterial3D[]>();
  private readonly tileCounts = new Map<number, number>();
  private readonly selectionBuf: GroundItemScoreSlot[] = [];
  private readonly selectionPool: GroundItemScoreSlot[] = [];
  private shadowsEnabled = true;
  private unsubDrops: (() => void) | null = null;

  constructor(worldMap: WorldMapData, assets: AssetLoader) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.sharedGeos = this.createSharedGeometries();
    this.unsubDrops = this.assets.onItemDropModelLoaded((dropId, asset) => {
      this.onItemDropLoaded(dropId, asset);
    });
  }

  private getCachedDropMaterials(
    dropModelId: string,
    asset: WorldModelAsset,
    tintHex: string
  ): BaseMaterial3D[] {
    const isTintable = TINTABLE_DROP_MODELS.has(dropModelId);
    const key = `drop:${dropModelId}:${isTintable ? tintHex : '_'}`;
    const existing = this.sharedMatCache.get(key);
    if (existing && Array.isArray(existing)) return existing;

    const tintNum = hexToRgbNumber(tintHex);
    const mats: BaseMaterial3D[] = [];
    for (let i = 0; i < asset.parts.length; i++) {
      const srcMat = asset.parts[i].material;
      if (isTintable) {
        mats.push(srcMat.clone({ baseColor: tintNum }));
      } else {
        mats.push(srcMat.clone());
      }
    }
    this.sharedMatCache.set(key, mats);
    return mats;
  }

  private getCachedWorldMaterials(worldId: string, asset: WorldModelAsset): BaseMaterial3D[] {
    const key = `world:${worldId}`;
    const existing = this.sharedMatCache.get(key);
    if (existing && Array.isArray(existing)) return existing;

    const mats = asset.parts.map((p) => p.material.clone());
    this.sharedMatCache.set(key, mats);
    return mats;
  }

  private getCachedEquipMaterial(
    equipMeshId: string,
    baseMaterial: Material3D,
    tintable: boolean,
    tintHex: string
  ): BaseMaterial3D {
    const key = `equip:${equipMeshId}:${tintable ? tintHex : '_'}`;
    const existing = this.sharedMatCache.get(key);
    if (existing && !Array.isArray(existing)) return existing;

    const mat = tintable
      ? baseMaterial.clone({ baseColor: hexToRgbNumber(tintHex) })
      : baseMaterial.clone();
    this.sharedMatCache.set(key, mat);
    return mat;
  }

  private getCachedProcMaterial(colorHex: string): BaseMaterial3D {
    const key = `proc:${colorHex}`;
    const existing = this.sharedMatCache.get(key);
    if (existing && !Array.isArray(existing)) return existing;

    const mat = createHdosPbrMaterial({
      label: `GroundProc_${colorHex}`,
      baseColor: colorHex,
      vertexColors: true,
    });
    this.sharedMatCache.set(key, mat);
    return mat;
  }

  private populateDropContainer(
    container: Container3D,
    asset: WorldModelAsset,
    mats: BaseMaterial3D[]
  ): void {
    const oldChildren = container.removeChildren();
    for (let i = 0; i < oldChildren.length; i++) {
      oldChildren[i].destroy({ children: true });
    }
    for (let i = 0; i < asset.parts.length; i++) {
      const part = asset.parts[i];
      const mat = mats[i] ?? part.material;
      part.localMatrix.decompose(_partPos, _partQuat, _partScale);
      const isBlended = mat.alphaMode === 'blend';
      const mesh = new Mesh3D({
        geometry: part.geometry,
        material: mat,
        position: _partPos,
        quaternion: _partQuat,
        scale: _partScale,
        castShadow: this.shadowsEnabled && !isBlended,
        receiveShadow: this.shadowsEnabled,
      });
      container.addChild(mesh);
    }
  }

  private onItemDropLoaded(dropId: string, asset: WorldModelAsset): void {
    // Evict any stale cache entries for this dropId so real loaded PBR materials replace fallbacks cleanly
    const prefix = `drop:${dropId}:`;
    for (const [key, cached] of this.sharedMatCache) {
      if (key.startsWith(prefix)) {
        if (Array.isArray(cached)) {
          for (let i = 0; i < cached.length; i++) cached[i].destroy();
        } else {
          cached.destroy();
        }
        this.sharedMatCache.delete(key);
      }
    }

    for (const tracked of this.items.values()) {
      if (tracked.dropModelId !== dropId) continue;
      // Hot-swap fallback geometry to newly loaded HDOS sculpted Blender `.glb` using shared cached material!
      const mats = this.getCachedDropMaterials(dropId, asset, resolveItemTintHex(tracked.state, tracked.itemDef));
      this.populateDropContainer(tracked.mesh, asset, mats);
      tracked.mesh.rotation.x = 0;
      tracked.mesh.scale.set(1);
      if (tracked.state.itemId === 'coins') {
        const q = tracked.state.qty;
        const s = q >= 10000 ? 1.35 : q >= 1000 ? 1.2 : q >= 100 ? 1.08 : 0.92;
        tracked.mesh.scale.set(s);
      }
    }
  }

  private createSharedGeometries(): Record<GroundGeoKind, Geometry3D> {
    const coins = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.16,
        radiusBottom: 0.19,
        height: 0.08,
        radialSegments: 7,
        ty: 0.04,
        hex: '#FFFFFF',
        topLift: 0.12,
        bottomDarken: 0.15,
      })
    );
    const bones = buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 0.32,
        height: 0.07,
        depth: 0.12,
        ty: 0.04,
        hex: '#FFFFFF',
        topLift: 0.1,
        bottomDarken: 0.12,
      })
    );
    const logs = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.08,
        radiusBottom: 0.09,
        height: 0.42,
        radialSegments: 6,
        rz: Math.PI * 0.5,
        ty: 0.08,
        hex: '#FFFFFF',
        topLift: 0.08,
        bottomDarken: 0.15,
      })
    );
    const ore = buffersToGeometry3D(
      createPrimitiveBuffers('icosahedron', {
        radius: 0.14,
        detail: 0,
        sx: 1.1,
        sy: 0.72,
        sz: 1.0,
        ty: 0.09,
        hex: '#FFFFFF',
        topLift: 0.12,
        bottomDarken: 0.18,
      })
    );
    const bar = buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 0.28,
        height: 0.09,
        depth: 0.14,
        ty: 0.045,
        hex: '#FFFFFF',
        topLift: 0.1,
        bottomDarken: 0.14,
      })
    );
    const rune = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.14,
        radiusBottom: 0.15,
        height: 0.05,
        radialSegments: 8,
        ty: 0.03,
        hex: '#FFFFFF',
        topLift: 0.14,
        bottomDarken: 0.1,
      })
    );
    const potion = buffersToGeometry3D(
      createPrimitiveBuffers('cylinder', {
        radiusTop: 0.06,
        radiusBottom: 0.1,
        height: 0.22,
        radialSegments: 6,
        ty: 0.11,
        hex: '#FFFFFF',
        topLift: 0.12,
        bottomDarken: 0.12,
      })
    );
    const note = buffersToGeometry3D(
      createPrimitiveBuffers('cube', {
        width: 0.28,
        height: 0.025,
        depth: 0.24,
        ty: 0.02,
        hex: '#E0CFA6',
        topLift: 0.08,
        bottomDarken: 0.12,
      })
    );
    const pouch = buffersToGeometry3D(
      createPrimitiveBuffers('icosahedron', {
        radius: 0.15,
        detail: 0,
        sx: 1.0,
        sy: 0.72,
        sz: 1.0,
        ty: 0.1,
        hex: '#FFFFFF',
        topLift: 0.1,
        bottomDarken: 0.15,
      })
    );

    return { coins, bones, logs, ore, bar, rune, potion, note, pouch };
  }

  private classifyItem(item: ItemDef | undefined, noted: boolean): GroundGeoKind {
    if (noted) return 'note';
    if (!item) return 'pouch';
    const id = item.id;
    if (id === 'coins') return 'coins';
    if (id.includes('bones')) return 'bones';
    if (id.includes('logs')) return 'logs';
    if (id.includes('_ore') || id === 'coal' || id === 'clay' || id === 'rune_essence') return 'ore';
    if (id.includes('_bar')) return 'bar';
    if (id.endsWith('_rune')) return 'rune';
    if (item.potionEffect || id === 'vial' || id.includes('dye')) return 'potion';
    return 'pouch';
  }

  private createGroundNode(
    g: GroundItemState,
    item: ItemDef | undefined,
    dropModelId: string | null
  ): Container3D {
    const colorHex = resolveItemTintHex(g, item);
    const root = new Container3D({ label: `GroundItem_${g.id}_${g.itemId}` });

    // 1. Prefer dedicated sculpted HDOS 3D ground-drop `.glb` from `public/assets/models/items/`!
    if (dropModelId) {
      const dropAsset = this.assets.getItemDropModelSync(dropModelId);
      if (dropAsset && !dropAsset.isFallback) {
        const mats = this.getCachedDropMaterials(dropModelId, dropAsset, colorHex);
        this.populateDropContainer(root, dropAsset, mats);
        if (dropModelId === 'coins_pile') {
          const s = g.qty >= 10000 ? 1.35 : g.qty >= 1000 ? 1.2 : g.qty >= 100 ? 1.08 : 0.92;
          root.scale.set(s);
        }
        return root;
      }
    }

    // 1b. Reward Casket uses sculpted glowing HDOS clue_casket.glb from world models!
    if (!g.noted && item?.id === 'reward_casket_beginner') {
      const casketAsset = this.assets.getWorldModelSync('clue_casket');
      if (casketAsset && !casketAsset.isFallback) {
        const mats = this.getCachedWorldMaterials('clue_casket', casketAsset);
        this.populateDropContainer(root, casketAsset, mats);
        root.scale.set(0.42);
        return root;
      }
    }

    // 2. Fall back to real Blender sculpted weapon/armor geometry on the ground if available!
    if (!g.noted && item?.equipMeshId) {
      const equipAsset = this.assets.getEquipmentMesh(item.equipMeshId);
      if (equipAsset) {
        const mat = this.getCachedEquipMaterial(
          item.equipMeshId,
          equipAsset.baseMaterial,
          equipAsset.tintable,
          colorHex
        );
        const child = new Mesh3D({
          geometry: equipAsset.geometry,
          material: mat,
          scale: 0.42,
          rotation: { x: Math.PI * 0.5, y: 0, z: 0 },
          position: { x: 0, y: 0.06, z: 0 },
          castShadow: this.shadowsEnabled,
          receiveShadow: this.shadowsEnabled,
        });
        root.addChild(child);
        return root;
      }
    }

    // 3. Lightweight procedural fallback while/if optional drop `.glb` isn't present
    const kind = this.classifyItem(item, g.noted);
    const geo = this.sharedGeos[kind];
    const mat = this.getCachedProcMaterial(colorHex);
    const child = new Mesh3D({
      geometry: geo,
      material: mat,
      castShadow: this.shadowsEnabled,
      receiveShadow: this.shadowsEnabled,
    });
    if (kind === 'coins') {
      const tierScale = g.qty >= 10000 ? 1.55 : g.qty >= 1000 ? 1.35 : g.qty >= 100 ? 1.15 : g.qty >= 25 ? 1.0 : 0.8;
      child.scale.set(tierScale, Math.min(2.2, tierScale * 1.1), tierScale);
    }
    root.addChild(child);
    return root;
  }

  public applyTickGroundItems(
    tick: number,
    activePlane: Plane,
    groundItems: readonly GroundItemState[],
    focusX?: number,
    focusZ?: number
  ): void {
    this.tileCounts.clear();

    // Hard cap MAX_VISIBLE_GROUND_ITEMS (96) prioritizing closest & highest-qty stacks during 10k-player drop parties!
    let count = groundItems.length;
    let useSelection = false;
    if (count > MAX_VISIBLE_GROUND_ITEMS) {
      useSelection = true;
      const hasFocus = focusX !== undefined && focusZ !== undefined;
      for (let i = 0; i < count; i++) {
        const g = groundItems[i];
        const planePenalty = g.plane <= activePlane ? 0 : 10000;
        const distSq = hasFocus ? (g.x + 0.5 - focusX) ** 2 + (g.z + 0.5 - focusZ) ** 2 : 0;
        const qtyBoost = Math.min(25, Math.log10(Math.max(1, g.qty)) * 4);
        const score = planePenalty + distSq - qtyBoost;

        let slot = this.selectionPool[i];
        if (!slot) {
          slot = { item: g, score };
          this.selectionPool[i] = slot;
        } else {
          slot.item = g;
          slot.score = score;
        }
        this.selectionBuf[i] = slot;
      }
      this.selectionBuf.length = count;
      this.selectionBuf.sort(compareGroundItemScores);
      count = MAX_VISIBLE_GROUND_ITEMS;
    }

    for (let i = 0; i < count; i++) {
      const g = useSelection ? this.selectionBuf[i].item : groundItems[i];
      const itemDef = getItemByNumericId(g.itemNumericId) ?? getItem(g.itemId);
      const tKey = (g.plane << 22) | ((g.x & 0x7ff) << 11) | (g.z & 0x7ff);
      const stackIdx = this.tileCounts.get(tKey) ?? 0;
      this.tileCounts.set(tKey, stackIdx + 1);

      const angle = stackIdx * 2.1;
      const rad = stackIdx === 0 ? 0 : Math.min(0.28, 0.14 + stackIdx * 0.04);
      const wx = g.x + 0.5 + Math.cos(angle) * rad;
      const wz = g.z + 0.5 + Math.sin(angle) * rad;
      const wy = getTileHeight(this.worldMap, g.plane, wx, wz) + 0.02;

      let tracked = this.items.get(g.id);
      if (!tracked) {
        const dropModelId = resolveItemDropModelId(itemDef, g.noted);
        const node = this.createGroundNode(g, itemDef, dropModelId);
        node.position.set(wx, wy, wz);
        node.rotation.y = (g.id * 1.618) % (Math.PI * 2);
        node.visible = g.plane <= activePlane;
        this.group.addChild(node);

        tracked = {
          state: g,
          itemDef,
          dropModelId,
          worldX: wx,
          worldY: wy,
          worldZ: wz,
          mesh: node,
          lastSeenTick: tick,
        };
        this.items.set(g.id, tracked);
      } else {
        tracked.state = g;
        tracked.worldX = wx;
        tracked.worldY = wy;
        tracked.worldZ = wz;
        tracked.mesh.position.set(wx, wy, wz);
        tracked.mesh.visible = g.plane <= activePlane;
        tracked.lastSeenTick = tick;
      }
    }

    // Despawned items destroy only their scene nodes — materials stay in sharedMatCache (zero GPU churn!)
    for (const [id, tracked] of this.items) {
      if (tracked.lastSeenTick !== tick) {
        tracked.mesh.destroy({ children: true });
        this.items.delete(id);
      }
    }
  }

  public setActivePlane(plane: Plane): void {
    for (const tracked of this.items.values()) {
      tracked.mesh.visible = tracked.state.plane <= plane;
    }
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    for (const tracked of this.items.values()) {
      for (let i = 0; i < tracked.mesh.children.length; i++) {
        const child = tracked.mesh.children[i];
        if (child instanceof Mesh3D) {
          child.castShadow = enabled && child.material.alphaMode !== 'blend';
          child.receiveShadow = enabled;
          child.invalidate();
        }
      }
    }
  }

  public getTrackedItems(): IterableIterator<TrackedGroundItemVisual> {
    return this.items.values();
  }

  public getStats(): { visibleItems: number; cachedMaterials: number } {
    return {
      visibleItems: this.items.size,
      cachedMaterials: this.sharedMatCache.size,
    };
  }

  public dispose(): void {
    this.unsubDrops?.();
    this.unsubDrops = null;
    for (const tracked of this.items.values()) {
      tracked.mesh.destroy({ children: true });
    }
    this.items.clear();
    for (const cached of this.sharedMatCache.values()) {
      if (Array.isArray(cached)) {
        for (let i = 0; i < cached.length; i++) cached[i].destroy();
      } else {
        cached.destroy();
      }
    }
    this.sharedMatCache.clear();
    this.tileCounts.clear();
    this.selectionBuf.length = 0;
    this.selectionPool.length = 0;
    for (const geo of Object.values(this.sharedGeos)) {
      geo.destroy(true);
    }
    this.group.destroy({ children: true });
  }
}
