// Authentic OSRS Death, 15:00 Persistent Gravestone & Death's Office System
// Owned by @server-gameplay.

import { ITEMS_BY_ID } from '../../shared/items.js';
import {
  INVENTORY_SIZE,
  LUMBRIDGE_SPAWN,
  getWildernessLevel,
  type EquipmentSlot,
  type GravestoneItem,
  type GravestoneSummary,
  type DeathOfficeSummary,
  type ItemStack,
  type Plane,
} from '../../shared/types.js';
import type { SkillId } from '../../shared/skills.js';
import { getZoneAt, isWalkableTile } from '../../shared/worldMap.js';
import { DUNGEON_PORTALS } from '../../shared/regions/dungeons.js';
import type { C2SMessage, S2CMessage } from '../../shared/protocol.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';

export const GRAVESTONE_MAX_SECONDS = 900; // 15:00 online countdown
export const GRAVESTONE_FREE_THRESHOLD_GP = 100_000;
export const GRAVESTONE_ITEM_FEE_CAP_GP = 100_000;
export const GRAVESTONE_TOTAL_FEE_CAP_GP = 500_000;
export const GRAVESTONE_MAX_ENTRIES = 120;
export const GRAVESTONE_INTERACT_REACH = 3;
const MAX_SAFE_STACK = 2_147_483_647;
const DRAGON_SLAYER_REQ_ITEMS = new Set<string>([
  'rune_platebody',
  'green_dhide_body',
]);
const pendingGravestoneLoot = new Set<number>();

// ============================================================================
// FORMATTING & PURE FEE / AREA HELPERS
// ============================================================================

export function formatGravestoneTime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isSafeDeathArea(player: ServerPlayer): boolean {
  if (player.tutorialStep < 25) return true;
  const { x, z } = player;
  // Tutorial Island surface or Tutorial Cavern
  if (x >= 695 && x <= 785 && z >= 952 && z <= 1012) return true;
  if (x >= 820 && x <= 896 && z >= 8 && z <= 60) return true;
  // TzHaar Fight Cave safe minigame
  if (x >= 20 && x <= 92 && z >= 14 && z <= 76) return true;
  const zone = getZoneAt(x, z);
  if (
    zone.id === 'tutorial_island' ||
    zone.id === 'cavern_tutorial' ||
    zone.id === 'tzhaar_fight_cave' ||
    zone.id === 'duel_arena'
  ) {
    return true;
  }
  return false;
}

export function calcGravestoneItemValues(
  itemId: string,
  qty: number,
  noted?: boolean
): GravestoneItem {
  const def = ITEMS_BY_ID[itemId];
  const cleanQty = Math.max(1, Math.min(MAX_SAFE_STACK, Math.floor(qty)));
  const unitValueGp = Math.max(0, Math.floor(def?.value ?? 0));
  let reclaimFeeGp = 0;
  if (unitValueGp >= GRAVESTONE_FREE_THRESHOLD_GP) {
    const unitFee = Math.min(
      GRAVESTONE_ITEM_FEE_CAP_GP,
      Math.floor(unitValueGp * 0.01)
    );
    reclaimFeeGp = Math.min(GRAVESTONE_ITEM_FEE_CAP_GP, unitFee * cleanQty);
  }
  return {
    itemId,
    qty: cleanQty,
    noted: noted ? true : undefined,
    reclaimFeeGp,
    unitValueGp,
  };
}

export function computeGravestoneTotalFee(items: readonly GravestoneItem[]): number {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum += Math.max(0, Math.floor(items[i].reclaimFeeGp));
  }
  return Math.min(GRAVESTONE_TOTAL_FEE_CAP_GP, sum);
}

export function computeLostStacksGravestoneFee(lost: readonly ItemStack[]): number {
  let sum = 0;
  for (let i = 0; i < lost.length; i++) {
    const s = lost[i];
    if (!s || s.qty <= 0) continue;
    sum += calcGravestoneItemValues(s.itemId, s.qty, s.noted).reclaimFeeGp;
  }
  return Math.min(GRAVESTONE_TOTAL_FEE_CAP_GP, sum);
}

function mergeGravestoneItemList(
  existing: readonly GravestoneItem[],
  incoming: readonly GravestoneItem[]
): GravestoneItem[] {
  const out: GravestoneItem[] = [];
  const pushOne = (raw: GravestoneItem) => {
    const def = ITEMS_BY_ID[raw.itemId];
    if (!def || raw.qty <= 0) return;
    const isStackable = Boolean(def.stackable || raw.noted);
    if (isStackable) {
      const match = out.find(
        (e) => e.itemId === raw.itemId && Boolean(e.noted) === Boolean(raw.noted)
      );
      if (match) {
        const mergedQty = Math.min(MAX_SAFE_STACK, match.qty + raw.qty);
        const recomputed = calcGravestoneItemValues(
          match.itemId,
          mergedQty,
          match.noted
        );
        match.qty = recomputed.qty;
        match.reclaimFeeGp = recomputed.reclaimFeeGp;
        match.unitValueGp = recomputed.unitValueGp;
        return;
      }
    }
    out.push(calcGravestoneItemValues(raw.itemId, raw.qty, raw.noted));
  };

  for (let i = 0; i < existing.length; i++) pushOne(existing[i]);
  for (let i = 0; i < incoming.length; i++) pushOne(incoming[i]);
  return out;
}

function recalcGravestoneMetadata(gs: GravestoneSummary): void {
  gs.itemCount = gs.items.length;
  gs.totalFeeGp = computeGravestoneTotalFee(gs.items);
}

/**
 * Resolves a safe, accessible gravestone placement tile.
 * Dangerous boss chambers (KBD, God Wars, Giant Mole, Barrows, Elvarg) place the gravestone
 * at the safe chamber entry / outside the boss door so players can reclaim gear cleanly!
 */
export function resolveSafeGravestoneLocation(
  world: WorldHost,
  plane: Plane,
  x: number,
  z: number
): { plane: Plane; x: number; z: number; regionName: string } {
  let targetPlane: Plane = plane;
  let targetX = x;
  let targetZ = z;
  let regionOverride: string | null = null;

  // 1. King Black Dragon Lair -> safe entry lever alcove
  if (x >= 820 && x <= 862 && z >= 942 && z <= 976) {
    targetPlane = DUNGEON_PORTALS.kbdLair.entry.plane;
    targetX = DUNGEON_PORTALS.kbdLair.entry.x;
    targetZ = DUNGEON_PORTALS.kbdLair.entry.z;
    regionOverride = 'KBD Lair Entrance';
  }
  // 2. Giant Mole Lair -> safe entry rope tile
  else if (x >= 870 && x <= 944 && z >= 942 && z <= 976) {
    targetPlane = DUNGEON_PORTALS.giantMoleLair.entry.plane;
    targetX = DUNGEON_PORTALS.giantMoleLair.entry.x;
    targetZ = DUNGEON_PORTALS.giantMoleLair.entry.z;
    regionOverride = 'Giant Mole Lair Entrance';
  }
  // 3. Barrows 6-Tomb Crypt -> safe entry stairs tile
  else if (x >= 934 && x <= 1018 && z >= 982 && z <= 1016) {
    targetPlane = DUNGEON_PORTALS.barrowsCrypt.entry.plane;
    targetX = DUNGEON_PORTALS.barrowsCrypt.entry.x;
    targetZ = DUNGEON_PORTALS.barrowsCrypt.entry.z;
    regionOverride = 'Barrows Crypt Entrance';
  }
  // 4. God Wars Dungeon (Bandos chamber) -> safe west entry outside General Graardor's door
  else if (x >= 24 && x <= 88 && z >= 120 && z <= 174) {
    targetPlane = DUNGEON_PORTALS.godWarsDungeon.entry.plane;
    targetX = DUNGEON_PORTALS.godWarsDungeon.entry.x;
    targetZ = DUNGEON_PORTALS.godWarsDungeon.entry.z;
    regionOverride = 'God Wars Dungeon Entrance';
  }
  // 5. Elvarg's Lair (east of Elvarg gate x=886, z=548 inside Karamja/Crandor Cavern) -> safely west of gate
  else if (x >= 886 && x <= 914 && z >= 534 && z <= 568) {
    targetPlane = 0;
    targetX = 884;
    targetZ = 548;
    regionOverride = "Outside Elvarg's Lair";
  }

  // Ensure exact tile is walkable; spiral-search up to radius 6 if needed
  if (!isWalkableTile(world.map, targetPlane, targetX, targetZ)) {
    let found = false;
    for (let r = 1; r <= 6 && !found; r++) {
      for (let dz = -r; dz <= r && !found; dz++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = targetX + dx;
          const cz = targetZ + dz;
          if (isWalkableTile(world.map, targetPlane, cx, cz)) {
            targetX = cx;
            targetZ = cz;
            found = true;
          }
        }
      }
    }
    if (!found) {
      targetPlane = LUMBRIDGE_SPAWN.plane;
      targetX = LUMBRIDGE_SPAWN.x;
      targetZ = LUMBRIDGE_SPAWN.z;
    }
  }

  const zone = getZoneAt(targetX, targetZ);
  return {
    plane: targetPlane,
    x: targetX,
    z: targetZ,
    regionName: regionOverride ?? zone.name ?? 'Gielinor',
  };
}

// ============================================================================
// PERSISTENCE & SYNC
// ============================================================================

function ensureDeathRuntime(player: ServerPlayer): void {
  if (player.activeGravestone === undefined) player.activeGravestone = null;
  if (!Array.isArray(player.deathOfficeItems)) player.deathOfficeItems = [];
  if (typeof player.deathCofferGp !== 'number' || !Number.isFinite(player.deathCofferGp)) {
    player.deathCofferGp = 0;
  }
  if (typeof player.gravestoneTickAccum !== 'number' || !Number.isFinite(player.gravestoneTickAccum)) {
    player.gravestoneTickAccum = 0;
  }
}

export function buildDeathOfficeSummary(player: ServerPlayer): DeathOfficeSummary {
  ensureDeathRuntime(player);
  const items = player.deathOfficeItems ?? [];
  const gs = player.activeGravestone ?? null;
  // Summoning an active gravestone into Death's Office is always free (0 gp) —
  // players pay each high-value item's reclaim fee ONCE when reclaiming from Death's Office (zero double-charge!).
  const gravestoneSummonFeeGp = 0;
  return {
    itemCount: items.length,
    totalFeeGp: computeGravestoneTotalFee(items),
    cofferGp: Math.max(0, Math.floor(player.deathCofferGp ?? 0)),
    items: items.map((it) => ({ ...it })),
    hasActiveGravestone: gs !== null && gs.items.length > 0,
    gravestoneSummonFeeGp,
  };
}

export function syncPlayerGravestone(world: WorldHost, player: ServerPlayer): void {
  ensureDeathRuntime(player);
  world.sendJson(player, {
    t: 'gravestone_sync',
    gravestone: player.activeGravestone
      ? {
          ...player.activeGravestone,
          items: player.activeGravestone.items.map((it) => ({ ...it })),
        }
      : null,
    deathOfficeCount: player.deathOfficeItems?.length ?? 0,
    cofferGp: Math.max(0, Math.floor(player.deathCofferGp ?? 0)),
  });
}

function persistGravestone(world: WorldHost, player: ServerPlayer): void {
  if (player.ephemeral || player.isBot) return;
  const gs = player.activeGravestone;
  if (!gs || gs.items.length === 0) {
    world.db?.deleteGravestone?.(player.accountId);
    return;
  }
  world.db?.saveGravestone?.({
    account_id: player.accountId,
    gravestone_id: gs.id,
    plane: gs.plane,
    x: gs.x,
    z: gs.z,
    region_name: gs.regionName,
    remaining_seconds: Math.max(0, Math.floor(gs.remainingSeconds)),
    max_seconds: Math.max(1, Math.floor(gs.maxSeconds)),
    items_json: JSON.stringify(gs.items),
    created_at: Date.now(),
  });
}

function persistDeathOffice(world: WorldHost, player: ServerPlayer): void {
  if (player.ephemeral || player.isBot) return;
  ensureDeathRuntime(player);
  world.db?.saveDeathOffice?.({
    account_id: player.accountId,
    items_json: JSON.stringify(player.deathOfficeItems ?? []),
    coffer_gp: Math.max(0, Math.floor(player.deathCofferGp ?? 0)),
    updated_at: Date.now(),
  });
}

function parsePersistedItems(json: string): GravestoneItem[] {
  try {
    const raw = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    const out: GravestoneItem[] = [];
    for (let i = 0; i < raw.length; i++) {
      const e = raw[i];
      if (!e || typeof e.itemId !== 'string' || !(e.itemId in ITEMS_BY_ID)) continue;
      const qty = Math.floor(Number(e.qty));
      if (!Number.isFinite(qty) || qty <= 0) continue;
      out.push(calcGravestoneItemValues(e.itemId, qty, Boolean(e.noted)));
    }
    return out;
  } catch {
    return [];
  }
}

export function loadPlayerDeathState(world: WorldHost, player: ServerPlayer): void {
  ensureDeathRuntime(player);
  if (player.ephemeral || player.isBot) {
    syncPlayerGravestone(world, player);
    return;
  }

  const officeRow = world.db?.loadDeathOffice?.(player.accountId) ?? null;
  if (officeRow) {
    player.deathOfficeItems = parsePersistedItems(officeRow.items_json);
    player.deathCofferGp = Math.max(0, Math.floor(officeRow.coffer_gp));
  } else {
    player.deathOfficeItems = [];
    player.deathCofferGp = 0;
  }

  const gsRow = world.db?.loadGravestone?.(player.accountId) ?? null;
  if (gsRow) {
    const items = parsePersistedItems(gsRow.items_json);
    if (items.length === 0) {
      world.db?.deleteGravestone?.(player.accountId);
      player.activeGravestone = null;
    } else if (gsRow.remaining_seconds <= 0) {
      // Already expired previously — transfer safely into Death's Office!
      player.deathOfficeItems = mergeGravestoneItemList(
        player.deathOfficeItems,
        items
      );
      player.activeGravestone = null;
      world.db?.deleteGravestone?.(player.accountId);
      persistDeathOffice(world, player);
    } else {
      const gs: GravestoneSummary = {
        id: gsRow.gravestone_id,
        ownerId: player.id,
        ownerName: player.displayName,
        plane: (Math.max(0, Math.min(2, Math.floor(gsRow.plane))) as Plane),
        x: Math.floor(gsRow.x),
        z: Math.floor(gsRow.z),
        regionName: gsRow.region_name || 'Gielinor',
        remainingSeconds: Math.min(
          GRAVESTONE_MAX_SECONDS,
          Math.max(1, Math.floor(gsRow.remaining_seconds))
        ),
        maxSeconds: Math.max(60, Math.floor(gsRow.max_seconds)),
        totalFeeGp: computeGravestoneTotalFee(items),
        itemCount: items.length,
        items,
      };
      player.activeGravestone = gs;
      world.addChat(
        player,
        `Your gravestone is still active in ${gs.regionName} (${gs.x}, ${gs.z}) with ${formatGravestoneTime(gs.remainingSeconds)} remaining.`,
        'alert'
      );
    }
  } else {
    player.activeGravestone = null;
  }

  if ((player.deathOfficeItems?.length ?? 0) > 0) {
    world.addChat(
      player,
      `Death is holding ${player.deathOfficeItems.length} item stack(s) for you at Lumbridge Church Graveyard.`,
      'game'
    );
  }

  player.gravestoneTickAccum = 0;
  syncPlayerGravestone(world, player);
}

export function savePlayerDeathState(world: WorldHost, player: ServerPlayer): void {
  pendingGravestoneLoot.delete(player.id);
  if (player.ephemeral || player.isBot) return;
  ensureDeathRuntime(player);
  persistGravestone(world, player);
  if ((player.deathOfficeItems?.length ?? 0) > 0 || (player.deathCofferGp ?? 0) > 0) {
    persistDeathOffice(world, player);
  }
}

// ============================================================================
// GRAVESTONE CREATION, SECOND-DEATH MERGE & ONLINE COUNTDOWN
// ============================================================================

export function createOrMergePlayerGravestone(
  world: WorldHost,
  player: ServerPlayer,
  deathPlane: Plane,
  deathX: number,
  deathZ: number,
  lostStacks: readonly ItemStack[]
): GravestoneSummary | null {
  ensureDeathRuntime(player);
  const incoming: GravestoneItem[] = [];
  for (let i = 0; i < lostStacks.length; i++) {
    const s = lostStacks[i];
    if (!s || s.qty <= 0) continue;
    if (!(s.itemId in ITEMS_BY_ID)) continue;
    incoming.push(calcGravestoneItemValues(s.itemId, s.qty, s.noted));
  }
  if (incoming.length === 0) {
    syncPlayerGravestone(world, player);
    return player.activeGravestone ?? null;
  }

  const loc = resolveSafeGravestoneLocation(world, deathPlane, deathX, deathZ);
  const prev = player.activeGravestone;
  const mergedAll = mergeGravestoneItemList(prev?.items ?? [], incoming);

  // If merging exceeds gravestone capacity, safely route overflow into Death's Office (ZERO item deletion!)
  let keptInStone = mergedAll;
  if (mergedAll.length > GRAVESTONE_MAX_ENTRIES) {
    keptInStone = mergedAll.slice(0, GRAVESTONE_MAX_ENTRIES);
    const overflow = mergedAll.slice(GRAVESTONE_MAX_ENTRIES);
    player.deathOfficeItems = mergeGravestoneItemList(
      player.deathOfficeItems ?? [],
      overflow
    );
    persistDeathOffice(world, player);
    world.addChat(
      player,
      `${overflow.length} overflow item(s) were transferred safely to Death's Office at Lumbridge Graveyard.`,
      'game'
    );
  }

  const gs: GravestoneSummary = {
    id: prev?.id ?? `gs_${player.accountId}_${Date.now()}`,
    ownerId: player.id,
    ownerName: player.displayName,
    plane: loc.plane,
    x: loc.x,
    z: loc.z,
    regionName: loc.regionName,
    remainingSeconds: GRAVESTONE_MAX_SECONDS,
    maxSeconds: GRAVESTONE_MAX_SECONDS,
    totalFeeGp: computeGravestoneTotalFee(keptInStone),
    itemCount: keptInStone.length,
    items: keptInStone,
  };

  player.activeGravestone = gs;
  player.gravestoneTickAccum = 0;
  persistGravestone(world, player);
  syncPlayerGravestone(world, player);

  const feeNote =
    gs.totalFeeGp > 0
      ? ` (Reclaim fee: ${gs.totalFeeGp.toLocaleString()} gp)`
      : ' (Free reclaim!)';
  world.addChat(
    player,
    prev
      ? `Your previous gravestone items were merged into your new Gravestone in ${gs.regionName} (${gs.x}, ${gs.z}) for 15:00${feeNote}.`
      : `Your items have been placed in a Gravestone in ${gs.regionName} (${gs.x}, ${gs.z}) for 15:00${feeNote}. Return to reclaim them, or visit Death at Lumbridge Church Graveyard if it expires.`,
    'alert'
  );
  return gs;
}

export function expireGravestoneToDeathOffice(
  world: WorldHost,
  player: ServerPlayer
): void {
  ensureDeathRuntime(player);
  const gs = player.activeGravestone;
  if (!gs) return;

  if (gs.items.length > 0) {
    player.deathOfficeItems = mergeGravestoneItemList(
      player.deathOfficeItems ?? [],
      gs.items
    );
    persistDeathOffice(world, player);
  }

  player.activeGravestone = null;
  player.gravestoneTickAccum = 0;
  pendingGravestoneLoot.delete(player.id);
  world.db?.deleteGravestone?.(player.accountId);
  syncPlayerGravestone(world, player);
  world.sendJson(player, { t: 'modal_close' });
  world.addChat(
    player,
    'Your gravestone has crumbled! Death has safely collected your items — visit Death at Lumbridge Church Graveyard to reclaim them.',
    'alert'
  );
}

/**
 * Ticks active gravestone countdown strictly while the player is logged in!
 * Called once per 600ms server tick per online player.
 */
export function tickPlayerGravestone(
  world: WorldHost,
  player: ServerPlayer
): void {
  const gs = player.activeGravestone;
  if (!gs) {
    pendingGravestoneLoot.delete(player.id);
    return;
  }

  // If the player clicked Loot Gravestone from afar and just walked within reach, open modal immediately!
  if (pendingGravestoneLoot.has(player.id)) {
    if (player.dead || player.activeTradeId || player.plane !== gs.plane) {
      pendingGravestoneLoot.delete(player.id);
    } else if (isNearActiveGravestone(player, gs)) {
      pendingGravestoneLoot.delete(player.id);
      world.faceTile(player, gs.x, gs.z);
      openGravestoneModal(world, player);
    } else if (player.path.length === 0) {
      pendingGravestoneLoot.delete(player.id);
    }
  }

  player.gravestoneTickAccum = (player.gravestoneTickAccum ?? 0) + 600;
  if (player.gravestoneTickAccum < 1000) return;

  const elapsedSec = Math.floor(player.gravestoneTickAccum / 1000);
  player.gravestoneTickAccum -= elapsedSec * 1000;
  const prevSec = gs.remainingSeconds;
  gs.remainingSeconds = Math.max(0, gs.remainingSeconds - elapsedSec);

  if (gs.remainingSeconds <= 0) {
    expireGravestoneToDeathOffice(world, player);
    return;
  }

  // Milestone warnings
  if (prevSec > 300 && gs.remainingSeconds <= 300) {
    world.addChat(
      player,
      `Your gravestone in ${gs.regionName} has 5:00 remaining!`,
      'alert'
    );
  } else if (prevSec > 60 && gs.remainingSeconds <= 60) {
    world.addChat(
      player,
      `Your gravestone in ${gs.regionName} has 1:00 remaining!`,
      'alert'
    );
  } else if (prevSec > 15 && gs.remainingSeconds <= 15) {
    world.addChat(
      player,
      `Your gravestone in ${gs.regionName} is about to crumble (${gs.remainingSeconds}s left)!`,
      'alert'
    );
  }

  // Periodic SQLite checkpoint every 15s + HUD sync every 5s (and every 1s in final 15s)
  if (gs.remainingSeconds % 15 === 0) {
    persistGravestone(world, player);
  }
  if (gs.remainingSeconds <= 15 || gs.remainingSeconds % 5 === 0) {
    syncPlayerGravestone(world, player);
  }
}

// ============================================================================
// COIN PAYMENT CASCADE (COFFER -> INVENTORY -> BANK) & AUTO-EQUIP
// ============================================================================

function countBankCoins(player: ServerPlayer): number {
  let total = 0;
  for (let i = 0; i < player.bank.items.length; i++) {
    const s = player.bank.items[i];
    if (s && s.itemId === 'coins' && s.qty > 0) {
      total += s.qty;
    }
  }
  return total;
}

function removeBankCoins(player: ServerPlayer, amount: number): number {
  let remaining = Math.max(0, Math.floor(amount));
  let removed = 0;
  for (let i = player.bank.items.length - 1; i >= 0 && remaining > 0; i--) {
    const s = player.bank.items[i];
    if (!s || s.itemId !== 'coins' || s.qty <= 0) continue;
    const take = Math.min(s.qty, remaining);
    s.qty -= take;
    remaining -= take;
    removed += take;
    if (s.qty <= 0) {
      player.bank.items.splice(i, 1);
    }
  }
  return removed;
}

function deductDeathFee(
  world: WorldHost,
  player: ServerPlayer,
  amountGp: number
): { ok: boolean; available: number } {
  ensureDeathRuntime(player);
  const cost = Math.max(0, Math.floor(amountGp));
  if (cost <= 0) return { ok: true, available: 0 };

  const coffer = Math.max(0, Math.floor(player.deathCofferGp ?? 0));
  const invCoins = world.countItem(player, 'coins', { includeNoted: false });
  const bankCoins = countBankCoins(player);
  const available = coffer + invCoins + bankCoins;
  if (available < cost) {
    return { ok: false, available };
  }

  let rem = cost;
  let cofferChanged = false;
  let invChanged = false;
  let bankChanged = false;

  if (rem > 0 && coffer > 0) {
    const take = Math.min(coffer, rem);
    player.deathCofferGp = coffer - take;
    rem -= take;
    cofferChanged = true;
  }
  if (rem > 0 && invCoins > 0) {
    const take = Math.min(invCoins, rem);
    const removed = world.removeItem(player, 'coins', take, { noted: false });
    rem -= removed;
    if (removed > 0) invChanged = true;
  }
  if (rem > 0 && bankCoins > 0) {
    const removed = removeBankCoins(player, rem);
    rem -= removed;
    if (removed > 0) bankChanged = true;
  }

  if (cofferChanged) persistDeathOffice(world, player);
  if (invChanged) world.sendInventory(player);
  if (bankChanged) {
    if (player.bankOpen) {
      world.sendBank(player);
    } else {
      world.sendJson(player, {
        t: 'bank_sync',
        bank: player.bank,
      } as unknown as S2CMessage);
    }
  }
  player.dirty = true;
  return { ok: true, available };
}

function canPlayerMeetEquipRequirements(
  player: ServerPlayer,
  itemId: string
): boolean {
  const def = ITEMS_BY_ID[itemId];
  if (!def || !def.equipSlot) return false;
  if (
    DRAGON_SLAYER_REQ_ITEMS.has(def.id) &&
    (player.quests.dragon_slayer ?? 0) < 5
  ) {
    return false;
  }
  if (def.reqLevels) {
    for (const [skillKey, reqLvl] of Object.entries(def.reqLevels)) {
      const skill = skillKey as SkillId;
      if (reqLvl && player.skills[skill].level < reqLvl) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Attempts to equip a reclaimed item straight into an empty equipment slot (or merge stackable ammo),
 * returning true if fully placed into equipment.
 */
function tryAutoEquipReclaimedItem(
  player: ServerPlayer,
  item: GravestoneItem
): boolean {
  if (item.noted) return false;
  const def = ITEMS_BY_ID[item.itemId];
  if (!def || !def.equipSlot) return false;
  if (!canPlayerMeetEquipRequirements(player, item.itemId)) return false;

  const slot: EquipmentSlot = def.equipSlot;
  if (slot === 'ammo') {
    const cur = player.equipment.ammo;
    if (!cur) {
      player.equipment.ammo = { itemId: item.itemId, qty: item.qty };
      return true;
    }
    if (cur.itemId === item.itemId && cur.qty + item.qty <= MAX_SAFE_STACK) {
      cur.qty += item.qty;
      return true;
    }
    return false;
  }

  if (item.qty !== 1) return false;
  if (player.equipment[slot]) return false;
  if (slot === 'weapon' && def.twoHanded && player.equipment.shield) return false;
  if (slot === 'shield') {
    const wep = player.equipment.weapon;
    if (wep && ITEMS_BY_ID[wep.itemId]?.twoHanded) return false;
  }

  player.equipment[slot] = { itemId: item.itemId, qty: 1 };
  return true;
}

function canAutoEquipReclaimedItem(
  player: ServerPlayer,
  item: GravestoneItem
): boolean {
  if (item.noted) return false;
  const def = ITEMS_BY_ID[item.itemId];
  if (!def || !def.equipSlot) return false;
  if (!canPlayerMeetEquipRequirements(player, item.itemId)) return false;

  const slot: EquipmentSlot = def.equipSlot;
  if (slot === 'ammo') {
    const cur = player.equipment.ammo;
    return !cur || (cur.itemId === item.itemId && cur.qty + item.qty <= MAX_SAFE_STACK);
  }
  if (item.qty !== 1) return false;
  if (player.equipment[slot]) return false;
  if (slot === 'weapon' && def.twoHanded && player.equipment.shield) return false;
  if (slot === 'shield') {
    const wep = player.equipment.weapon;
    if (wep && ITEMS_BY_ID[wep.itemId]?.twoHanded) return false;
  }
  return true;
}

function countInvCoinSlotsFreedByFee(
  world: WorldHost,
  player: ServerPlayer,
  fee: number
): number {
  if (fee <= 0) return 0;
  const coffer = Math.max(0, Math.floor(player.deathCofferGp ?? 0));
  const remAfterCoffer = Math.max(0, fee - coffer);
  if (remAfterCoffer <= 0) return 0;
  const invCoins = world.countItem(player, 'coins', { includeNoted: false });
  if (invCoins <= 0 || remAfterCoffer < invCoins) return 0;
  const bankCoins = countBankCoins(player);
  if (coffer + invCoins + bankCoins < fee) return 0;
  let coinSlots = 0;
  for (let i = 0; i < player.inventory.length; i++) {
    const s = player.inventory[i];
    if (s && s.itemId === 'coins' && !s.noted && s.qty > 0) coinSlots++;
  }
  return coinSlots;
}

function canAcceptIntoInventory(
  world: WorldHost,
  player: ServerPlayer,
  item: GravestoneItem,
  extraFreeSlots = 0
): boolean {
  const def = ITEMS_BY_ID[item.itemId];
  if (!def) return false;
  if (def.stackable || item.noted) {
    const existing = player.inventory.find(
      (s) => s && s.itemId === item.itemId && Boolean(s.noted) === Boolean(item.noted)
    );
    if (existing) {
      return existing.qty + item.qty <= MAX_SAFE_STACK;
    }
    return world.freeInventorySlots(player) + extraFreeSlots >= 1;
  }
  return world.freeInventorySlots(player) + extraFreeSlots >= item.qty;
}

// ============================================================================
// RECLAIM ACTIONS (GRAVESTONE & DEATH'S OFFICE)
// ============================================================================

export function openGravestoneModal(world: WorldHost, player: ServerPlayer): void {
  ensureDeathRuntime(player);
  const gs = player.activeGravestone;
  if (!gs || gs.items.length === 0) {
    world.addChat(player, 'You do not have an active gravestone.');
    return;
  }
  world.sendJson(player, {
    t: 'gravestone_open',
    gravestone: {
      ...gs,
      items: gs.items.map((it) => ({ ...it })),
    },
  });
}

export function openDeathOfficeModal(world: WorldHost, player: ServerPlayer): void {
  ensureDeathRuntime(player);
  world.sendJson(player, {
    t: 'death_office_open',
    office: buildDeathOfficeSummary(player),
  });
}

function isNearActiveGravestone(player: ServerPlayer, gs: GravestoneSummary): boolean {
  if (player.plane !== gs.plane) return false;
  return (
    Math.max(Math.abs(player.x - gs.x), Math.abs(player.z - gs.z)) <=
    GRAVESTONE_INTERACT_REACH
  );
}

function takeSingleItemFromContainer(
  world: WorldHost,
  player: ServerPlayer,
  list: GravestoneItem[],
  index: number,
  autoEquip: boolean,
  remainingTotalFeeCap: number
): { ok: boolean; equipped: boolean; feePaid: number; reason?: string } {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    return { ok: false, equipped: false, feePaid: 0, reason: 'Invalid item slot.' };
  }
  const item = list[index];
  const fee = Math.min(remainingTotalFeeCap, Math.max(0, Math.floor(item.reclaimFeeGp)));

  // Pre-verify placement BEFORE deducting fee!
  const willEquip = autoEquip && canAutoEquipReclaimedItem(player, item);
  const extraFree = willEquip ? 0 : countInvCoinSlotsFreedByFee(world, player, fee);

  if (!willEquip && !canAcceptIntoInventory(world, player, item, extraFree)) {
    return {
      ok: false,
      equipped: false,
      feePaid: 0,
      reason: 'You do not have enough free inventory space.',
    };
  }

  const pay = deductDeathFee(world, player, fee);
  if (!pay.ok) {
    return {
      ok: false,
      equipped: false,
      feePaid: 0,
      reason: `You need ${fee.toLocaleString()} gp (Coffer, Inventory, or Bank) to reclaim that item.`,
    };
  }

  list.splice(index, 1);
  let equipped = false;
  if (autoEquip && tryAutoEquipReclaimedItem(player, item)) {
    equipped = true;
    player.metaVersion++;
  } else {
    world.giveItem(player, item.itemId, item.qty, {
      noted: Boolean(item.noted),
      dropIfFull: false,
    });
  }

  return { ok: true, equipped, feePaid: fee };
}

function takeAllItemsFromContainer(
  world: WorldHost,
  player: ServerPlayer,
  list: GravestoneItem[],
  autoEquip: boolean
): { takenCount: number; equippedCount: number; totalFeePaid: number; skippedReason?: string } {
  let takenCount = 0;
  let equippedCount = 0;
  let totalFeePaid = 0;
  let skippedReason: string | undefined;

  const getItemRawFee = (item: GravestoneItem): number =>
    Math.max(0, Math.floor(item.reclaimFeeGp || 0));

  const runAutoEquipPass = (predicate: (item: GravestoneItem) => boolean): void => {
    let i = 0;
    while (i < list.length) {
      const item = list[i];
      if (!predicate(item) || !canAutoEquipReclaimedItem(player, item)) {
        i++;
        continue;
      }
      const capRem = Math.max(0, GRAVESTONE_TOTAL_FEE_CAP_GP - totalFeePaid);
      const fee = Math.min(capRem, getItemRawFee(item));
      const pay = deductDeathFee(world, player, fee);
      if (!pay.ok) {
        skippedReason = `Insufficient coins to pay the remaining reclaim fee (${fee.toLocaleString()} gp needed).`;
        i++;
        continue;
      }
      list.splice(i, 1);
      tryAutoEquipReclaimedItem(player, item);
      player.metaVersion++;
      takenCount++;
      equippedCount++;
      totalFeePaid += fee;
    }
  };

  const runInventoryPass = (predicate: (item: GravestoneItem) => boolean): void => {
    let i = 0;
    while (i < list.length) {
      const item = list[i];
      if (!predicate(item)) {
        i++;
        continue;
      }
      const capRem = Math.max(0, GRAVESTONE_TOTAL_FEE_CAP_GP - totalFeePaid);
      const fee = Math.min(capRem, getItemRawFee(item));
      const extraFree = countInvCoinSlotsFreedByFee(world, player, fee);
      if (!canAcceptIntoInventory(world, player, item, extraFree)) {
        if (!skippedReason) {
          skippedReason = 'Your inventory is full — remaining items stay safely stored.';
        }
        i++;
        continue;
      }
      const pay = deductDeathFee(world, player, fee);
      if (!pay.ok) {
        skippedReason = `Insufficient coins to pay the remaining reclaim fee (${fee.toLocaleString()} gp needed).`;
        i++;
        continue;
      }
      list.splice(i, 1);
      world.giveItem(player, item.itemId, item.qty, {
        noted: Boolean(item.noted),
        dropIfFull: false,
      });
      takenCount++;
      totalFeePaid += fee;
    }
  };

  // Pass 0: Reclaim FREE unnoted coins VERY FIRST so coins stored inside the gravestone /
  // Death's Office immediately fund paid reclaim fees in a single Take-All click!
  runInventoryPass(
    (item) => item.itemId === 'coins' && !item.noted && getItemRawFee(item) === 0
  );

  // Pass 1: FREE wearable gear (auto-equip directly into empty slots using 0 inventory slots)
  if (autoEquip) {
    runAutoEquipPass((item) => getItemRawFee(item) === 0);
  }

  // Pass 2: Remaining FREE items (reclaimFeeGp === 0) into inventory BEFORE paid items
  runInventoryPass((item) => getItemRawFee(item) === 0);

  // Pass 3: PAID wearable gear (auto-equip into empty slots, funded by Pass 0 coins + coffer/inv/bank)
  if (autoEquip) {
    runAutoEquipPass((item) => getItemRawFee(item) > 0);
  }

  // Pass 4: Remaining PAID items (reclaimFeeGp > 0) into inventory
  runInventoryPass((item) => getItemRawFee(item) > 0);

  if (list.length === 0) {
    skippedReason = undefined;
  }

  return { takenCount, equippedCount, totalFeePaid, skippedReason };
}

// ============================================================================
// C2S MESSAGE HANDLER, DEATH NPC DIALOGUE & DEATH'S DOMAIN PORTAL
// ============================================================================

export function handleDeathMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  ensureDeathRuntime(player);

  if (
    pendingGravestoneLoot.has(player.id) &&
    msg.t !== 'gravestone_interact' &&
    (msg.t === 'walk' ||
      msg.t === 'interact_object' ||
      msg.t === 'interact_npc' ||
      msg.t === 'interact_wall' ||
      msg.t === 'interact_ground' ||
      msg.t === 'interact_player')
  ) {
    pendingGravestoneLoot.delete(player.id);
  }

  if (msg.t === 'gravestone_interact') {
    const gs = player.activeGravestone;
    if (!gs || gs.items.length === 0) {
      world.addChat(player, 'You do not have an active gravestone.');
      return true;
    }
    if (msg.action === 'examine') {
      world.addChat(
        player,
        `Your gravestone in ${gs.regionName} (${gs.x}, ${gs.z}) holds ${gs.itemCount} item stack(s). Time remaining: ${formatGravestoneTime(gs.remainingSeconds)}.`
      );
      return true;
    }
    if (msg.action === 'check') {
      syncPlayerGravestone(world, player);
      const feeText =
        gs.totalFeeGp > 0 ? `${gs.totalFeeGp.toLocaleString()} gp` : 'Free';
      world.addChat(
        player,
        `Gravestone in ${gs.regionName} (${gs.x}, ${gs.z}) — ${gs.itemCount} item(s), ${formatGravestoneTime(gs.remainingSeconds)} left, reclaim fee: ${feeText}.`
      );
      return true;
    }
    // action === 'loot'
    if (player.dead) return true;
    if (player.activeTradeId) {
      world.addChat(player, 'You cannot loot your gravestone while in a trade.');
      return true;
    }
    if (!isNearActiveGravestone(player, gs)) {
      if (player.plane === gs.plane) {
        const queued = world.queuePathTo(player, gs.x, gs.z, { adjacent: true });
        if (queued) {
          pendingGravestoneLoot.add(player.id);
          world.addChat(player, 'Walking toward your gravestone...');
          return true;
        }
      }
      world.addChat(
        player,
        `You are too far from your gravestone in ${gs.regionName} (${gs.x}, ${gs.z}). Walk closer to loot it, or visit Death at Lumbridge Church Graveyard to summon it.`
      );
      return true;
    }
    world.faceTile(player, gs.x, gs.z);
    openGravestoneModal(world, player);
    return true;
  }

  if (msg.t === 'gravestone_take') {
    if (player.dead || player.activeTradeId) return true;
    const gs = player.activeGravestone;
    if (!gs || gs.items.length === 0) {
      world.sendJson(player, { t: 'modal_close' });
      return true;
    }
    if (!isNearActiveGravestone(player, gs)) {
      world.addChat(player, 'You must be next to your gravestone to reclaim items.');
      return true;
    }
    const res = takeSingleItemFromContainer(
      world,
      player,
      gs.items,
      msg.index,
      Boolean(msg.autoEquip),
      gs.totalFeeGp
    );
    if (!res.ok) {
      if (res.reason) world.addChat(player, res.reason, 'game');
      return true;
    }
    recalcGravestoneMetadata(gs);
    world.recalcWeight(player);
    world.sendInventory(player);
    if (res.equipped) world.sendEquipment(player);
    world.sendSfx(player, 'pickup');
    if (gs.items.length === 0) {
      player.activeGravestone = null;
      player.gravestoneTickAccum = 0;
      world.db?.deleteGravestone?.(player.accountId);
      syncPlayerGravestone(world, player);
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(player, 'You have reclaimed all items from your gravestone!', 'milestone');
    } else {
      persistGravestone(world, player);
      syncPlayerGravestone(world, player);
      openGravestoneModal(world, player);
    }
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'gravestone_take_all') {
    if (player.dead || player.activeTradeId) return true;
    const gs = player.activeGravestone;
    if (!gs || gs.items.length === 0) {
      world.sendJson(player, { t: 'modal_close' });
      return true;
    }
    if (!isNearActiveGravestone(player, gs)) {
      world.addChat(player, 'You must be next to your gravestone to reclaim items.');
      return true;
    }
    const res = takeAllItemsFromContainer(
      world,
      player,
      gs.items,
      Boolean(msg.autoEquip)
    );
    recalcGravestoneMetadata(gs);
    world.recalcWeight(player);
    world.sendInventory(player);
    if (res.equippedCount > 0) world.sendEquipment(player);
    if (res.takenCount > 0) world.sendSfx(player, 'pickup');
    if (gs.items.length === 0) {
      player.activeGravestone = null;
      player.gravestoneTickAccum = 0;
      world.db?.deleteGravestone?.(player.accountId);
      syncPlayerGravestone(world, player);
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(
        player,
        `Reclaimed ${res.takenCount} item stack(s) from your gravestone${res.equippedCount > 0 ? ` (${res.equippedCount} re-equipped)` : ''}!`,
        'milestone'
      );
    } else {
      persistGravestone(world, player);
      syncPlayerGravestone(world, player);
      openGravestoneModal(world, player);
      if (res.skippedReason) {
        world.addChat(player, res.skippedReason, 'game');
      }
    }
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'death_office_open_req') {
    if (player.dead || player.activeTradeId) return true;
    openDeathOfficeModal(world, player);
    return true;
  }

  if (msg.t === 'death_office_take') {
    if (player.dead || player.activeTradeId) return true;
    const list = player.deathOfficeItems ?? [];
    const curTotalFee = computeGravestoneTotalFee(list);
    const res = takeSingleItemFromContainer(
      world,
      player,
      list,
      msg.index,
      Boolean(msg.autoEquip),
      curTotalFee
    );
    if (!res.ok) {
      if (res.reason) world.addChat(player, res.reason, 'game');
      return true;
    }
    persistDeathOffice(world, player);
    world.recalcWeight(player);
    world.sendInventory(player);
    if (res.equipped) world.sendEquipment(player);
    world.sendSfx(player, 'pickup');
    syncPlayerGravestone(world, player);
    openDeathOfficeModal(world, player);
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'death_office_take_all') {
    if (player.dead || player.activeTradeId) return true;
    const list = player.deathOfficeItems ?? [];
    if (list.length === 0) {
      world.addChat(player, 'Death is not currently holding any items for you.');
      openDeathOfficeModal(world, player);
      return true;
    }
    const res = takeAllItemsFromContainer(
      world,
      player,
      list,
      Boolean(msg.autoEquip)
    );
    persistDeathOffice(world, player);
    world.recalcWeight(player);
    world.sendInventory(player);
    if (res.equippedCount > 0) world.sendEquipment(player);
    if (res.takenCount > 0) world.sendSfx(player, 'pickup');
    syncPlayerGravestone(world, player);
    openDeathOfficeModal(world, player);
    if (res.takenCount > 0 && list.length === 0) {
      world.addChat(
        player,
        `Reclaimed all ${res.takenCount} item stack(s) from Death's Office${res.equippedCount > 0 ? ` (${res.equippedCount} re-equipped)` : ''}!`,
        'milestone'
      );
    } else if (res.skippedReason) {
      world.addChat(player, res.skippedReason, 'game');
    }
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'death_office_summon_gravestone') {
    if (player.dead || player.activeTradeId) return true;
    const gs = player.activeGravestone;
    if (!gs || gs.items.length === 0) {
      world.addChat(player, 'You do not have an active gravestone in the world to summon.');
      return true;
    }
    // Summoning into Death's Office is free (0 gp) — item reclaim fees are charged ONCE on reclaim (zero double-charge).
    player.deathOfficeItems = mergeGravestoneItemList(
      player.deathOfficeItems ?? [],
      gs.items
    );
    player.activeGravestone = null;
    player.gravestoneTickAccum = 0;
    world.db?.deleteGravestone?.(player.accountId);
    persistDeathOffice(world, player);
    syncPlayerGravestone(world, player);
    openDeathOfficeModal(world, player);
    world.sendSfx(player, 'teleport');
    world.addChat(
      player,
      "Death reaches across Gielinor and summons your gravestone's belongings straight into his Office.",
      'milestone'
    );
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'death_coffer_deposit') {
    if (player.dead || player.activeTradeId) return true;
    const amt = Math.floor(Number(msg.amountGp));
    if (!Number.isFinite(amt) || amt <= 0 || amt > MAX_SAFE_STACK) {
      world.addChat(player, 'Enter a valid coin amount to deposit into Death\'s Coffer.');
      return true;
    }
    const invCoins = world.countItem(player, 'coins', { includeNoted: false });
    const bankCoins = countBankCoins(player);
    if (invCoins + bankCoins < amt) {
      world.addChat(player, `You do not have ${amt.toLocaleString()} coins to deposit.`);
      return true;
    }
    let rem = amt;
    if (invCoins > 0) {
      const take = Math.min(invCoins, rem);
      rem -= world.removeItem(player, 'coins', take, { noted: false });
      world.sendInventory(player);
    }
    if (rem > 0) {
      rem -= removeBankCoins(player, rem);
      if (player.bankOpen) {
        world.sendBank(player);
      } else {
        world.sendJson(player, {
          t: 'bank_sync',
          bank: player.bank,
        } as unknown as S2CMessage);
      }
    }
    const deposited = amt - rem;
    player.deathCofferGp = Math.min(
      MAX_SAFE_STACK,
      (player.deathCofferGp ?? 0) + deposited
    );
    persistDeathOffice(world, player);
    syncPlayerGravestone(world, player);
    openDeathOfficeModal(world, player);
    world.addChat(
      player,
      `Deposited ${deposited.toLocaleString()} gp into Death's Coffer (Balance: ${player.deathCofferGp.toLocaleString()} gp).`,
      'game'
    );
    world.savePlayerDirty(player, true);
    return true;
  }

  return false;
}

export function buildDeathNpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): ActiveDialogueStep | null {
  if (npc.typeId !== 'death_reaper') return null;
  ensureDeathRuntime(player);
  const officeCount = player.deathOfficeItems?.length ?? 0;
  const gs = player.activeGravestone;

  const lines: string[] = [
    'Greetings, mortal. I am Death — keeper of lost souls and misplaced belongings.',
  ];
  if (officeCount > 0) {
    lines.push(
      `I am currently safeguarding ${officeCount} item stack(s) for you in my Office.`
    );
  } else if (gs) {
    lines.push(
      `Your gravestone currently stands in ${gs.regionName} (${gs.x}, ${gs.z}) with ${formatGravestoneTime(gs.remainingSeconds)} remaining.`
    );
  } else {
    lines.push(
      'Should you ever fall in battle, your belongings rest in a 15-minute gravestone — and anything left behind comes safely to me.'
    );
  }

  const options: { id: string; label: string }[] = [
    { id: 'reclaim', label: "I'd like to reclaim my lost items." },
  ];
  if (gs && gs.items.length > 0) {
    options.push({
      id: 'summon',
      label: "Bring my active gravestone to Death's Office.",
    });
  }
  options.push(
    { id: 'explain', label: 'How do gravestones and death fees work?' },
    { id: 'bye', label: 'Nothing right now, thank you.' }
  );

  return {
    npcId: npc.id,
    npcName: npc.archetype.name,
    npcModelId: npc.archetype.modelId,
    lines,
    options,
    onOption: (optId) => {
      if (optId === 'reclaim') {
        world.sendDialogue(player, null);
        openDeathOfficeModal(world, player);
      } else if (optId === 'summon') {
        world.sendDialogue(player, null);
        handleDeathMessage(world, player, { t: 'death_office_summon_gravestone' });
      } else if (optId === 'explain') {
        world.sendDialogue(player, {
          npcId: npc.id,
          npcName: npc.archetype.name,
          npcModelId: npc.archetype.modelId,
          lines: [
            'On a PvM death you keep your 3 most valuable items (+1 with Protect Item) plus untradeables. The rest rest inside a 15:00 Gravestone that only counts down while you are online.',
            'Items worth under 100,000 gp are always FREE to reclaim! High-value items carry a modest 1% fee (capped at 100k per item, 500k total). Anything left after 15:00 is held permanently here in Death\'s Office.',
          ],
          options: [
            { id: 'reclaim_now', label: "Open Death's Office." },
            { id: 'close', label: 'Got it, thanks!' },
          ],
          onOption: (sub) => {
            world.sendDialogue(player, null);
            if (sub === 'reclaim_now') openDeathOfficeModal(world, player);
          },
        });
      } else {
        world.sendDialogue(player, null);
      }
    },
  };
}

export function isDeathsDomainPortalObject(obj: {
  name?: string;
  questTag?: string;
  modelId?: string;
}): boolean {
  if (obj.questTag === 'deaths_domain_portal') return true;
  const n = (obj.name ?? '').toLowerCase();
  return n.includes("death's domain") || n.includes('deaths domain');
}
