// Shared Zero-Allocation O(1) Caches for 10,000-Player Worst-Case Tick Performance
// Used across prayer.ts, combat.ts, magic.ts, npcAI.ts, skilling.ts, and tutorial.ts.

import { sumEquipmentBonuses, type ItemBonuses } from '../../shared/items.js';
import {
  getPrayerMultipliers,
  type PrayerId,
  type PrayerMultipliers,
} from '../../shared/prayers.js';
import type { BuildingMeta, WallEdgeDef } from '../../shared/types.js';
import type { WorldMapData } from '../../shared/worldMap.js';
import type { ServerPlayer } from '../types.js';

// Frozen zero-allocation default prayer multipliers for idle / non-praying players
export const DEFAULT_PRAYER_MULTIPLIERS: Readonly<PrayerMultipliers> = Object.freeze(
  getPrayerMultipliers([])
);

// Per-array reference cache for active prayer multipliers (activePrayers is replaced on toggle!)
const prayerMultCache = new WeakMap<readonly PrayerId[], Readonly<PrayerMultipliers>>();

export function getCachedPrayerMultipliers(
  activePrayers: readonly PrayerId[]
): Readonly<PrayerMultipliers> {
  if (activePrayers.length === 0) {
    return DEFAULT_PRAYER_MULTIPLIERS;
  }
  let cached = prayerMultCache.get(activePrayers);
  if (!cached) {
    cached = getPrayerMultipliers(activePrayers);
    prayerMultCache.set(activePrayers, cached);
  }
  return cached;
}

// Per-player equipment bonus cache keyed on `player.metaVersion` (invalidated automatically on equip/unequip/death)
interface BonusCacheEntry {
  version: number;
  bonuses: ItemBonuses;
}

const playerBonusCache = new WeakMap<ServerPlayer, BonusCacheEntry>();
const equipIdScratch: string[] = [];

export function getCachedEquipmentBonuses(player: ServerPlayer): ItemBonuses {
  const cached = playerBonusCache.get(player);
  if (cached && cached.version === player.metaVersion) {
    return cached.bonuses;
  }

  equipIdScratch.length = 0;
  const eq = player.equipment;
  if (eq) {
    if (eq.head) equipIdScratch.push(eq.head.itemId);
    if (eq.cape) equipIdScratch.push(eq.cape.itemId);
    if (eq.neck) equipIdScratch.push(eq.neck.itemId);
    if (eq.ammo) equipIdScratch.push(eq.ammo.itemId);
    if (eq.weapon) equipIdScratch.push(eq.weapon.itemId);
    if (eq.body) equipIdScratch.push(eq.body.itemId);
    if (eq.shield) equipIdScratch.push(eq.shield.itemId);
    if (eq.legs) equipIdScratch.push(eq.legs.itemId);
    if (eq.hands) equipIdScratch.push(eq.hands.itemId);
    if (eq.feet) equipIdScratch.push(eq.feet.itemId);
    if (eq.ring) equipIdScratch.push(eq.ring.itemId);
  }

  const bonuses = sumEquipmentBonuses(equipIdScratch);
  equipIdScratch.length = 0;

  if (cached) {
    cached.version = player.metaVersion;
    cached.bonuses = bonuses;
  } else {
    playerBonusCache.set(player, { version: player.metaVersion, bonuses });
  }
  return bonuses;
}

// Per-WorldMap O(1) lookup tables (eliminates linear scans over 11,061 walls & 88 buildings!)
interface WorldMapLookupCache {
  buildingsById: Map<number, BuildingMeta>;
  buildingsByName: Map<string, BuildingMeta>;
  tollGateWall: WallEdgeDef | undefined;
}

const worldMapCache = new WeakMap<WorldMapData, WorldMapLookupCache>();

function getMapCache(map: WorldMapData): WorldMapLookupCache {
  let entry = worldMapCache.get(map);
  if (entry) return entry;

  const buildingsById = new Map<number, BuildingMeta>();
  const buildingsByName = new Map<string, BuildingMeta>();
  for (const b of map.buildings) {
    buildingsById.set(b.id, b);
    buildingsByName.set(b.name, b);
  }

  let tollGateWall: WallEdgeDef | undefined;
  for (const w of map.walls) {
    if (w.kind === 'toll_gate') {
      tollGateWall = w;
      break;
    }
  }

  entry = { buildingsById, buildingsByName, tollGateWall };
  worldMapCache.set(map, entry);
  return entry;
}

export function getBuildingById(
  map: WorldMapData,
  buildingId: number
): BuildingMeta | undefined {
  if (buildingId <= 0) return undefined;
  return getMapCache(map).buildingsById.get(buildingId);
}

export function getBuildingByName(
  map: WorldMapData,
  name: string
): BuildingMeta | undefined {
  return getMapCache(map).buildingsByName.get(name);
}

export function getTollGateWall(map: WorldMapData): WallEdgeDef | undefined {
  return getMapCache(map).tollGateWall;
}
