// Authoritative 400-Slot Tabbed Bank System (Un-noting, Withdraw-as-Note, Swap/Insert, Auto-Tab Compaction)

import {
  BANK_SIZE,
  BankTabState,
  EQUIPMENT_SLOTS,
  INVENTORY_SIZE,
} from '../../shared/types.js';
import { getItem } from '../../shared/items.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { ServerPlayer, WorldHost } from '../types.js';
import {
  DEFAULT_INTERACT_REACH,
  MAX_INT32,
  getInventoryStackHeadroom,
  isNearBank,
  isValidNonNegativeInt,
  isValidPositiveInt32,
  isValidSlot,
} from './security.js';

const MAX_STACK = MAX_INT32;
const MAX_TABS = 10; // Tab 0 (main) + Tabs 1..9

/**
 * Compacts empty custom tabs (> 0) so tab numbers remain contiguous 0..tabCount-1.
 */
function compactBankTabs(bank: BankTabState): void {
  bank.maxSlots = BANK_SIZE;
  const nonZeroTabs = new Set<number>();
  for (const item of bank.items) {
    const t = Number.isInteger(item.tab) && item.tab > 0 ? Math.min(MAX_TABS - 1, item.tab) : 0;
    item.tab = t;
    if (t > 0) nonZeroTabs.add(t);
  }

  const sorted = Array.from(nonZeroTabs).sort((a, b) => a - b);
  const remap = new Map<number, number>();
  for (let i = 0; i < sorted.length; i++) {
    remap.set(sorted[i], i + 1);
  }

  for (const item of bank.items) {
    if (item.tab > 0) {
      item.tab = remap.get(item.tab) ?? 0;
    }
  }

  bank.tabCount = Math.max(1, sorted.length + 1);
  if (!Number.isInteger(bank.activeTab) || bank.activeTab < 0 || bank.activeTab >= bank.tabCount) {
    bank.activeTab = 0;
  }
}

/**
 * Internal helper that adds un-noted items directly into player.bank without sending network frames.
 * Returns the exact quantity deposited (0 if invalid or bank full).
 */
function depositRawToBank(
  player: ServerPlayer,
  itemId: string,
  qty: number,
  tab?: number
): number {
  if (!isValidPositiveInt32(qty)) return 0;
  const amount = qty;
  if (!getItem(itemId)) return 0;

  const bank = player.bank;
  bank.maxSlots = BANK_SIZE;

  // Stack onto existing bank entry (bank entries are always un-noted and unique by itemId)
  const existing = bank.items.find((entry) => entry.itemId === itemId);
  if (existing) {
    if (existing.noted) delete existing.noted;
    const headroom = MAX_STACK - existing.qty;
    if (headroom <= 0) return 0;
    const added = Math.min(amount, headroom);
    existing.qty += added;
    return added;
  }

  // Need a new bank slot
  if (bank.items.length >= BANK_SIZE) return 0;

  let targetTab =
    tab !== undefined && Number.isInteger(tab) ? tab : bank.activeTab;
  if (targetTab < 0) targetTab = 0;
  const maxAllowedTab = Math.min(MAX_TABS - 1, Math.max(1, bank.tabCount));
  if (targetTab > maxAllowedTab) targetTab = maxAllowedTab;

  const added = Math.min(amount, MAX_STACK);
  bank.items.push({
    itemId,
    qty: added,
    tab: targetTab,
  });

  if (targetTab >= bank.tabCount) {
    bank.tabCount = Math.min(MAX_TABS, targetTab + 1);
  }
  return added;
}

/**
 * Counts how many items matching (itemId, isNoted) exist across player's inventory.
 */
function countMatchingInventory(
  player: ServerPlayer,
  itemId: string,
  isNoted: boolean
): number {
  let total = 0;
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && s.itemId === itemId && Boolean(s.noted) === isNoted && s.qty > 0) {
      total += s.qty;
    }
  }
  return total;
}

/**
 * Removes up to `qty` matching (itemId, isNoted) items from player's inventory,
 * prioritizing `preferredSlot` first. Returns exact quantity removed.
 */
function removeMatchingInventory(
  player: ServerPlayer,
  itemId: string,
  isNoted: boolean,
  qty: number,
  preferredSlot?: number
): number {
  let remaining = Math.floor(qty);
  if (remaining <= 0) return 0;

  const takeFromSlot = (slotIdx: number): void => {
    if (remaining <= 0 || slotIdx < 0 || slotIdx >= INVENTORY_SIZE) return;
    const s = player.inventory[slotIdx];
    if (!s || s.itemId !== itemId || Boolean(s.noted) !== isNoted || s.qty <= 0) return;
    const take = Math.min(remaining, s.qty);
    s.qty -= take;
    remaining -= take;
    if (s.qty <= 0) {
      player.inventory[slotIdx] = null;
    }
  };

  if (preferredSlot !== undefined) {
    takeFromSlot(preferredSlot);
  }
  for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
    if (i === preferredSlot) continue;
    takeFromSlot(i);
  }

  return Math.floor(qty) - remaining;
}

/**
 * Opens the player's bank interface, clearing active actions and notifying Tutorial Island.
 */
export function openBank(world: WorldHost, player: ServerPlayer): void {
  if (player.dead) return;
  if (player.activeTradeId) {
    world.addChat(player, 'Finish your trade before opening the bank.');
    return;
  }
  if (!(player.isAdmin && player.remoteBankAccess) && !isNearBank(world, player, DEFAULT_INTERACT_REACH)) {
    world.addChat(player, 'You need to be closer to a bank to do that.');
    return;
  }

  world.clearPlayerActions(player);

  if (player.openShopId) {
    player.openShopId = null;
    world.sendJson(player, { t: 'shop_close' });
  }
  if (player.geOpen) {
    player.geOpen = false;
  }
  if (player.activeDialogue) {
    world.sendDialogue(player, null);
  }

  compactBankTabs(player.bank);
  player.bankOpen = true;
  world.sendBank(player);
  world.notifyTutorialEvent(player, { kind: 'bank_opened' });
}

/**
 * Closes the player's bank interface if open and notifies Tutorial Island.
 */
export function closeBank(world: WorldHost, player: ServerPlayer): void {
  if (!player.bankOpen) return;
  player.bankOpen = false;
  player.remoteBankAccess = false;
  world.sendJson(player, { t: 'bank_close' });
  world.notifyTutorialEvent(player, { kind: 'bank_closed' });
}

/**
 * Deposits (un-noted) items directly into the player's bank (also used by GE collect-to-bank).
 * Respects the 400-slot cap and stack limits. Returns the exact quantity deposited.
 */
export function depositItemToBank(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string,
  qty: number,
  tab?: number
): number {
  const deposited = depositRawToBank(player, itemId, qty, tab);
  if (deposited > 0) {
    world.savePlayerDirty(player);
    if (player.bankOpen) {
      world.sendBank(player);
    }
  }
  return deposited;
}

/**
 * Verifies the player has the bank open, is alive, not trading, and within reach (<= 4 tiles)
 * of a real bank booth/chest/banker. Closes bank automatically if forged/out of range.
 */
function ensureBankReady(world: WorldHost, player: ServerPlayer): boolean {
  if (!player.bankOpen || player.dead) return false;
  if (player.activeTradeId) {
    closeBank(world, player);
    world.addChat(player, 'You cannot use the bank while in a trade.');
    return false;
  }
  if (!(player.isAdmin && player.remoteBankAccess) && !isNearBank(world, player, DEFAULT_INTERACT_REACH)) {
    closeBank(world, player);
    world.addChat(player, 'You are too far away from the bank.');
    return false;
  }
  return true;
}

/**
 * Handles all C2S bank messages. Returns true if consumed.
 */
export function handleBankMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'close_modal') {
    if (player.bankOpen) {
      closeBank(world, player);
      return true;
    }
    return false;
  }

  switch (msg.t) {
    case 'bank_deposit': {
      if (!ensureBankReady(world, player)) return true;
      if (!isValidSlot(msg.invSlot, INVENTORY_SIZE)) return true;
      const slot = msg.invSlot;
      if (msg.tab !== undefined && !isValidNonNegativeInt(msg.tab, MAX_TABS)) {
        return true;
      }

      const stack = player.inventory[slot];
      if (!stack || !isValidPositiveInt32(stack.qty)) return true;
      const def = getItem(stack.itemId);
      if (!def) return true;

      const isNoted = Boolean(stack.noted);
      const available = Math.min(
        MAX_STACK,
        countMatchingInventory(player, stack.itemId, isNoted)
      );
      if (available <= 0) return true;

      let requested: number;
      if (msg.qty === 'all') {
        requested = available;
      } else if (isValidPositiveInt32(msg.qty)) {
        requested = msg.qty;
      } else {
        return true;
      }

      const targetQty = Math.min(requested, available);
      const deposited = depositRawToBank(player, stack.itemId, targetQty, msg.tab);
      if (deposited <= 0) {
        world.addChat(player, 'Your bank is full.');
        return true;
      }

      removeMatchingInventory(player, stack.itemId, isNoted, deposited, slot);

      if (deposited < targetQty) {
        world.addChat(player, 'Your bank is full.');
      }

      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendBank(player);
      world.savePlayerDirty(player);
      return true;
    }

    case 'bank_withdraw': {
      if (!ensureBankReady(world, player)) return true;
      if (!isValidNonNegativeInt(msg.bankIndex, player.bank.items.length)) {
        return true;
      }
      const bankIndex = msg.bankIndex;

      const entry = player.bank.items[bankIndex];
      if (!entry || !isValidPositiveInt32(entry.qty)) return true;
      const def = getItem(entry.itemId);
      if (!def) return true;

      let requested: number;
      if (msg.qty === 'all') {
        requested = entry.qty;
      } else if (isValidPositiveInt32(msg.qty)) {
        requested = msg.qty;
      } else {
        return true;
      }

      const wantNote =
        msg.asNote !== undefined ? Boolean(msg.asNote) : player.bank.withdrawAsNote;

      let withdrawAsNote = false;
      if (wantNote) {
        if (!def.stackable && def.noteable === true) {
          withdrawAsNote = true;
        } else {
          world.addChat(player, 'This item cannot be withdrawn as a note.');
          withdrawAsNote = false;
        }
      }

      let maxCanTake = Math.min(requested, entry.qty);

      if (withdrawAsNote || def.stackable) {
        const headroom = getInventoryStackHeadroom(
          player,
          entry.itemId,
          withdrawAsNote
        );
        if (headroom.hasStack) {
          maxCanTake = Math.min(maxCanTake, headroom.headroom);
        } else if (world.freeInventorySlots(player) < 1) {
          world.addChat(player, 'Not enough inventory space.');
          return true;
        } else {
          maxCanTake = Math.min(maxCanTake, MAX_STACK);
        }
      } else {
        const freeSlots = world.freeInventorySlots(player);
        if (freeSlots <= 0) {
          world.addChat(player, 'Not enough inventory space.');
          return true;
        }
        maxCanTake = Math.min(maxCanTake, freeSlots);
      }

      if (maxCanTake <= 0) {
        world.addChat(player, 'Not enough inventory space.');
        return true;
      }

      const added = world.giveItem(player, entry.itemId, maxCanTake, {
        noted: withdrawAsNote,
        dropIfFull: false,
      });

      if (added <= 0) {
        world.addChat(player, 'Not enough inventory space.');
        return true;
      }

      entry.qty -= added;
      if (entry.qty <= 0) {
        player.bank.items.splice(bankIndex, 1);
        compactBankTabs(player.bank);
      }

      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendBank(player);
      world.savePlayerDirty(player);
      return true;
    }

    case 'bank_deposit_inventory': {
      if (!ensureBankReady(world, player)) return true;
      let anyPresent = false;
      let anyDeposited = false;
      let hitFull = false;

      for (let i = 0; i < INVENTORY_SIZE; i++) {
        const stack = player.inventory[i];
        if (!stack || !isValidPositiveInt32(stack.qty)) continue;
        anyPresent = true;

        const deposited = depositRawToBank(player, stack.itemId, stack.qty);
        if (deposited > 0) {
          anyDeposited = true;
          if (deposited >= stack.qty) {
            player.inventory[i] = null;
          } else {
            stack.qty -= deposited;
            hitFull = true;
          }
        } else {
          hitFull = true;
        }
      }

      if (!anyPresent) {
        world.addChat(player, 'You have nothing to deposit.');
        return true;
      }
      if (hitFull) {
        world.addChat(player, 'Your bank is full.');
      }
      if (anyDeposited) {
        world.recalcWeight(player);
        world.sendInventory(player);
        world.sendBank(player);
        world.savePlayerDirty(player);
      }
      return true;
    }

    case 'bank_deposit_equipment': {
      if (!ensureBankReady(world, player)) return true;
      let anyWorn = false;
      let anyDeposited = false;
      let hitFull = false;

      for (const slot of EQUIPMENT_SLOTS) {
        const stack = player.equipment[slot];
        if (!stack || !isValidPositiveInt32(stack.qty)) continue;
        anyWorn = true;

        const deposited = depositRawToBank(player, stack.itemId, stack.qty);
        if (deposited > 0) {
          anyDeposited = true;
          if (deposited >= stack.qty) {
            delete player.equipment[slot];
            if (slot === 'weapon') {
              player.specArmed = false;
            }
          } else {
            stack.qty -= deposited;
            hitFull = true;
          }
        } else {
          hitFull = true;
        }
      }

      if (!anyWorn) {
        world.addChat(player, 'You are not wearing anything to deposit.');
        return true;
      }
      if (hitFull) {
        world.addChat(player, 'Your bank is full.');
      }
      if (anyDeposited) {
        player.metaVersion += 1;
        world.recalcWeight(player);
        world.sendEquipment(player);
        world.sendBank(player);
        world.savePlayerDirty(player);
      }
      return true;
    }

    case 'bank_move': {
      if (!ensureBankReady(world, player)) return true;
      const items = player.bank.items;
      if (!isValidNonNegativeInt(msg.fromIndex, items.length)) return true;
      const fromIndex = msg.fromIndex;

      const mode = msg.mode === 'insert' ? 'insert' : 'swap';

      if (msg.targetTab !== undefined) {
        if (!isValidNonNegativeInt(msg.targetTab, MAX_TABS)) return true;
        if (
          msg.toIndex !== undefined &&
          (typeof msg.toIndex !== 'number' || !Number.isSafeInteger(msg.toIndex))
        ) {
          return true;
        }
        const maxAllowed = Math.min(MAX_TABS - 1, Math.max(1, player.bank.tabCount));
        const targetTab = Math.max(0, Math.min(maxAllowed, msg.targetTab));
        const [moved] = items.splice(fromIndex, 1);
        moved.tab = targetTab;

        if (
          typeof msg.toIndex === 'number' &&
          msg.toIndex >= 0 &&
          msg.toIndex <= items.length
        ) {
          items.splice(msg.toIndex, 0, moved);
        } else {
          // Place at end of targetTab group (or end of array)
          let insertPos = items.length;
          for (let i = items.length - 1; i >= 0; i--) {
            if (items[i].tab === targetTab) {
              insertPos = i + 1;
              break;
            }
          }
          items.splice(insertPos, 0, moved);
        }

        if (targetTab >= player.bank.tabCount) {
          player.bank.tabCount = Math.min(MAX_TABS, targetTab + 1);
        }
        compactBankTabs(player.bank);
        world.sendBank(player);
        world.savePlayerDirty(player);
        return true;
      }

      if (!isValidNonNegativeInt(msg.toIndex, items.length)) return true;
      const toIndex = msg.toIndex;
      if (fromIndex === toIndex) return true;

      if (mode === 'swap') {
        const a = items[fromIndex];
        const b = items[toIndex];
        const tabA = a.tab;
        a.tab = b.tab;
        b.tab = tabA;
        items[fromIndex] = b;
        items[toIndex] = a;
      } else {
        const destTab = items[toIndex].tab;
        const [moved] = items.splice(fromIndex, 1);
        moved.tab = destTab;
        const clampedDest = Math.max(0, Math.min(items.length, toIndex));
        items.splice(clampedDest, 0, moved);
      }

      compactBankTabs(player.bank);
      world.sendBank(player);
      world.savePlayerDirty(player);
      return true;
    }

    case 'bank_settings': {
      if (!ensureBankReady(world, player)) return true;
      if (msg.withdrawAsNote !== undefined) {
        player.bank.withdrawAsNote = Boolean(msg.withdrawAsNote);
      }
      if (msg.rearrangeMode === 'swap' || msg.rearrangeMode === 'insert') {
        player.bank.rearrangeMode = msg.rearrangeMode;
      }
      if (
        msg.defaultQty === 1 ||
        msg.defaultQty === 5 ||
        msg.defaultQty === 10 ||
        msg.defaultQty === 'X' ||
        msg.defaultQty === 'all'
      ) {
        player.bank.defaultQty = msg.defaultQty;
      }
      if (msg.customX !== undefined) {
        if (!isValidPositiveInt32(msg.customX)) return true;
        player.bank.customX = msg.customX;
      }
      world.sendBank(player);
      world.savePlayerDirty(player);
      return true;
    }

    case 'bank_toggle_placeholders': {
      if (!ensureBankReady(world, player)) return true;
      (player.bank as unknown as { placeholders?: boolean }).placeholders = Boolean(msg.enabled);
      world.addChat(
        player,
        msg.enabled ? 'Bank placeholders enabled.' : 'Bank placeholders disabled.'
      );
      world.sendBank(player);
      world.savePlayerDirty(player);
      return true;
    }

    default:
      return false;
  }
}
