// Authoritative Gameplay Security, Anti-Dupe, Overflow & Spatial Reach Guards
// Zero-allocation per-WorldMap facility indices keep every check O(1)/microseconds at 10,000+ players.

import {
  INVENTORY_SIZE,
  type WorldObjectDef,
} from '../../shared/types.js';
import type { WorldMapData } from '../../shared/worldMap.js';
import type { ServerNpc, ServerPlayer, WorldHost } from '../types.js';

export const MAX_INT32 = 2_147_483_647;
export const DEFAULT_INTERACT_REACH = 4;
export const MAX_COMBAT_PACKET_DIST = 20;

// ============================================================================
// STRICT INTEGER & STACK OVERFLOW VALIDATION
// ============================================================================

export function isValidPositiveInt32(val: unknown): val is number {
  return (
    typeof val === 'number' &&
    Number.isSafeInteger(val) &&
    val >= 1 &&
    val <= MAX_INT32
  );
}

export function isValidNonNegativeInt(
  val: unknown,
  maxExclusive: number
): val is number {
  return (
    typeof val === 'number' &&
    Number.isSafeInteger(val) &&
    val >= 0 &&
    val < maxExclusive
  );
}

export function isValidSlot(
  val: unknown,
  size: number = INVENTORY_SIZE
): val is number {
  return isValidNonNegativeInt(val, size);
}

export function safeAddInt32(a: number, b: number): number | null {
  if (
    !Number.isSafeInteger(a) ||
    !Number.isSafeInteger(b) ||
    a < 0 ||
    b < 0
  ) {
    return null;
  }
  const sum = a + b;
  if (!Number.isSafeInteger(sum) || sum > MAX_INT32) return null;
  return sum;
}

export function safeMulInt32(a: number, b: number): number | null {
  if (
    !Number.isSafeInteger(a) ||
    !Number.isSafeInteger(b) ||
    a < 0 ||
    b < 0
  ) {
    return null;
  }
  const prod = a * b;
  if (!Number.isSafeInteger(prod) || prod > MAX_INT32) return null;
  return prod;
}

/**
 * Computes exact inventory stack headroom before hitting OSRS MAX_INT32 (2,147,483,647)
 * for stackable or noted items, preventing duplicate stacks or 32-bit overflow.
 */
export function getInventoryStackHeadroom(
  player: ServerPlayer,
  itemId: string,
  noted: boolean
): { hasStack: boolean; existingQty: number; headroom: number } {
  let hasStack = false;
  let existingQty = 0;
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && s.itemId === itemId && Boolean(s.noted) === noted && s.qty > 0) {
      hasStack = true;
      existingQty += s.qty;
    }
  }
  return {
    hasStack,
    existingQty,
    headroom: Math.max(0, MAX_INT32 - existingQty),
  };
}

// ============================================================================
// CACHED O(1) FACILITY PROXIMITY CHECKS (BLOCKS FORGED REMOTE PACKETS!)
// ============================================================================

interface FacilityIndex {
  bankObjects: WorldObjectDef[];
  geObjects: WorldObjectDef[];
  byCategory: Map<string, WorldObjectDef[]>;
}

const facilityCache = new WeakMap<WorldMapData, FacilityIndex>();

function getFacilityIndex(map: WorldMapData): FacilityIndex {
  let idx = facilityCache.get(map);
  if (idx) return idx;

  const bankObjects: WorldObjectDef[] = [];
  const geObjects: WorldObjectDef[] = [];
  const byCategory = new Map<string, WorldObjectDef[]>();

  for (let i = 0; i < map.objects.length; i++) {
    const obj = map.objects[i];
    if (obj.category === 'bank_booth' || obj.category === 'bank_chest') {
      bankObjects.push(obj);
    } else if (obj.category === 'ge_booth' || obj.category === 'ge_pillar') {
      geObjects.push(obj);
    }

    if (
      obj.category === 'anvil' ||
      obj.category === 'furnace' ||
      obj.category === 'range' ||
      obj.category === 'spinning_wheel' ||
      obj.category === 'runecraft_altar'
    ) {
      let arr = byCategory.get(obj.category);
      if (!arr) {
        arr = [];
        byCategory.set(obj.category, arr);
      }
      arr.push(obj);
    }
  }

  idx = { bankObjects, geObjects, byCategory };
  facilityCache.set(map, idx);
  return idx;
}

export function distToObjectFootprint(
  px: number,
  pz: number,
  obj: Pick<WorldObjectDef, 'x' | 'z' | 'width' | 'depth'>
): number {
  const minX = obj.x;
  const maxX = obj.x + Math.max(1, obj.width) - 1;
  const minZ = obj.z;
  const maxZ = obj.z + Math.max(1, obj.depth) - 1;
  const cx = Math.max(minX, Math.min(maxX, px));
  const cz = Math.max(minZ, Math.min(maxZ, pz));
  return Math.max(Math.abs(px - cx), Math.abs(pz - cz));
}

export function distToNpcFootprint(
  px: number,
  pz: number,
  npc: ServerNpc
): number {
  // Multi-tile NPCs are SW-anchored: [npc.x .. npc.x + size - 1], [npc.z - size + 1 .. npc.z]
  const size = Math.max(1, npc.archetype.size);
  const minX = npc.x;
  const maxX = npc.x + size - 1;
  const minZ = npc.z - size + 1;
  const maxZ = npc.z;
  const cx = Math.max(minX, Math.min(maxX, px));
  const cz = Math.max(minZ, Math.min(maxZ, pz));
  return Math.max(Math.abs(px - cx), Math.abs(pz - cz));
}

export function isNearObject(
  player: ServerPlayer,
  obj: WorldObjectDef,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  return (
    player.plane === obj.plane &&
    distToObjectFootprint(player.x, player.z, obj) <= maxDist
  );
}

export function isNearNpc(
  player: ServerPlayer,
  npc: ServerNpc,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  return (
    !npc.dead &&
    player.plane === npc.plane &&
    distToNpcFootprint(player.x, player.z, npc) <= maxDist
  );
}

export function findNearestObjectByCategory(
  world: WorldHost,
  player: ServerPlayer,
  category: string,
  maxDist: number = DEFAULT_INTERACT_REACH
): WorldObjectDef | undefined {
  const list = getFacilityIndex(world.map).byCategory.get(category);
  if (!list) return undefined;
  let best: WorldObjectDef | undefined;
  let bestDist = maxDist + 1;
  for (let i = 0; i < list.length; i++) {
    const obj = list[i];
    if (obj.plane !== player.plane) continue;
    const d = distToObjectFootprint(player.x, player.z, obj);
    if (d < bestDist) {
      bestDist = d;
      best = obj;
      if (d <= 1) break;
    }
  }
  return best;
}

export function isNearBank(
  world: WorldHost,
  player: ServerPlayer,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  const banks = getFacilityIndex(world.map).bankObjects;
  for (let i = 0; i < banks.length; i++) {
    const obj = banks[i];
    if (
      obj.plane === player.plane &&
      distToObjectFootprint(player.x, player.z, obj) <= maxDist
    ) {
      return true;
    }
  }

  const nearbyNpcs = world.getNearbyNpcs(
    player.plane,
    player.x,
    player.z,
    maxDist + 2
  );
  for (let i = 0; i < nearbyNpcs.length; i++) {
    const npc = nearbyNpcs[i];
    if (npc.archetype.isBanker && isNearNpc(player, npc, maxDist)) {
      return true;
    }
  }
  return false;
}

export function isNearGrandExchange(
  world: WorldHost,
  player: ServerPlayer,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  const ges = getFacilityIndex(world.map).geObjects;
  for (let i = 0; i < ges.length; i++) {
    const obj = ges[i];
    if (
      obj.plane === player.plane &&
      distToObjectFootprint(player.x, player.z, obj) <= maxDist
    ) {
      return true;
    }
  }

  const nearbyNpcs = world.getNearbyNpcs(
    player.plane,
    player.x,
    player.z,
    maxDist + 2
  );
  for (let i = 0; i < nearbyNpcs.length; i++) {
    const npc = nearbyNpcs[i];
    if (npc.archetype.isGeClerk && isNearNpc(player, npc, maxDist)) {
      return true;
    }
  }
  return false;
}

export function isNearShopNpc(
  world: WorldHost,
  player: ServerPlayer,
  shopId: string,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  const nearbyNpcs = world.getNearbyNpcs(
    player.plane,
    player.x,
    player.z,
    maxDist + 2
  );
  for (let i = 0; i < nearbyNpcs.length; i++) {
    const npc = nearbyNpcs[i];
    if (
      npc.archetype.shopId === shopId &&
      isNearNpc(player, npc, maxDist)
    ) {
      return true;
    }
  }
  return false;
}

export function isNearTanner(
  world: WorldHost,
  player: ServerPlayer,
  maxDist: number = DEFAULT_INTERACT_REACH
): boolean {
  const nearbyNpcs = world.getNearbyNpcs(
    player.plane,
    player.x,
    player.z,
    maxDist + 2
  );
  for (let i = 0; i < nearbyNpcs.length; i++) {
    const npc = nearbyNpcs[i];
    if (npc.archetype.isTanner && isNearNpc(player, npc, maxDist)) {
      return true;
    }
  }
  return false;
}
