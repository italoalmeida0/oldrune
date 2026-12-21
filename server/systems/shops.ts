// Authoritative NPC Shops System (All 13 OSRS Shops, Dynamic Stock Pricing & 30s Restock Ticker)

import {
  INVENTORY_SIZE,
  ShopItemEntry,
  ShopViewState,
} from '../../shared/types.js';
import { ItemDef, SHOPS, ShopDef, getItem } from '../../shared/items.js';
import { SHOP_KEEPER_TO_SHOP_ID } from '../../shared/shops_f2p_expansion.js';
import { WAVE6_SHOP_KEEPER_TO_SHOP_ID } from '../../shared/wave6_endgame.js';
import { MAX_QUEST_POINTS } from '../../shared/quests.js';

const BONUS_SHOP_KEEPERS: Record<string, string> = {
  fairy_shopkeeper: 'zanaris_dragon_market',
  lidio: 'warriors_guild_food',
  jatix: 'taverley_herblore_shop',
};

export function resolveShopIdForNpc(
  npcTypeId: string,
  archetypeShopId?: string
): string | undefined {
  return (
    archetypeShopId ??
    SHOP_KEEPER_TO_SHOP_ID[npcTypeId] ??
    BONUS_SHOP_KEEPERS[npcTypeId] ??
    WAVE6_SHOP_KEEPER_TO_SHOP_ID[npcTypeId]
  );
}
import type { C2SMessage } from '../../shared/protocol.js';
import type { ServerPlayer, ShopRuntimeState, WorldHost } from '../types.js';
import {
  DEFAULT_INTERACT_REACH,
  MAX_INT32,
  getInventoryStackHeadroom,
  isNearShopNpc,
  isValidPositiveInt32,
  isValidSlot,
  safeAddInt32,
} from './security.js';

const MAX_STACK = MAX_INT32;
const SHOP_RESTOCK_INTERVAL_TICKS = 50; // 30 seconds (50 * 600ms)
const MAX_SHOP_DISTINCT_ITEMS = 40;
const MAX_SHOP_BUY_PER_PACKET = 1000; // Caps per-packet loop iterations against CPU DoS

const AUTHENTIC_SHOP_BASE_VALUES: Record<string, number> = {
  rune_platebody: 65_000,
  rune_pickaxe: 32_000,
  rune_chainbody: 50_000,
  hill_giant_club: 50_000,
  bronze_pickaxe: 1,
  iron_pickaxe: 140,
  steel_pickaxe: 500,
  mithril_pickaxe: 1_300,
  adamant_pickaxe: 3_200,
};

function getAuthenticShopBaseValue(item: ItemDef): number {
  return AUTHENTIC_SHOP_BASE_VALUES[item.id] ?? item.value;
}

/**
 * Global minimum possible buy price per item across ALL 62 shops (including price overrides & 0.7x overstock floor).
 * Used to strictly guarantee sellPrice(anyShop, item) < buyPrice(anyShop, item) -> ZERO cross-shop or same-shop gold exploits!
 */
const GLOBAL_MIN_SHOP_BUY_PRICE = new Map<string, number>();
const GLOBAL_MIN_BASE_SHOP_PRICE = new Map<string, number>();

function recomputeGlobalMinShopPrices(): void {
  GLOBAL_MIN_SHOP_BUY_PRICE.clear();
  GLOBAL_MIN_BASE_SHOP_PRICE.clear();
  for (const shopDef of Object.values(SHOPS)) {
    const storeMult = shopDef.isGeneralStore ? 1.3 : 1.0;
    for (const entry of shopDef.stock) {
      const def = getItem(entry.itemId);
      if (!def) continue;
      const authVal = getAuthenticShopBaseValue(def);
      const baseBuy =
        entry.priceOverride !== undefined
          ? Math.max(1, entry.priceOverride)
          : Math.max(1, Math.round(authVal * storeMult));
      const minPossibleBuy =
        entry.priceOverride !== undefined
          ? Math.max(1, entry.priceOverride)
          : Math.max(1, Math.round(authVal * storeMult * 0.7));
      const prevMin = GLOBAL_MIN_SHOP_BUY_PRICE.get(def.id);
      if (prevMin === undefined || minPossibleBuy < prevMin) {
        GLOBAL_MIN_SHOP_BUY_PRICE.set(def.id, minPossibleBuy);
      }
      const prevBase = GLOBAL_MIN_BASE_SHOP_PRICE.get(def.id);
      if (prevBase === undefined || baseBuy < prevBase) {
        GLOBAL_MIN_BASE_SHOP_PRICE.set(def.id, baseBuy);
      }
    }
  }
}

recomputeGlobalMinShopPrices();

export function getGlobalMinShopBuyPrice(itemId: string): number | undefined {
  return GLOBAL_MIN_SHOP_BUY_PRICE.get(itemId);
}

export function getGlobalMinBaseShopPrice(itemId: string): number | undefined {
  return GLOBAL_MIN_BASE_SHOP_PRICE.get(itemId);
}

/**
 * Computes the dynamic OSRS shop buy price for a single unit given current stock vs base stock.
 */
export function calcBuyPrice(
  shopDef: ShopDef,
  runtime: ShopRuntimeState,
  item: ItemDef,
  currentStock: number
): number {
  const override = runtime.priceOverrides.get(item.id);
  if (override !== undefined) {
    return Math.max(1, override);
  }

  const baseQty = runtime.baseStock.get(item.id) ?? 0;
  let stockMultiplier = 1.0;

  if (baseQty > 0) {
    const ratio = (baseQty - currentStock) / baseQty;
    stockMultiplier = Math.max(0.7, Math.min(1.3, 1.0 + ratio * 0.3));
  } else {
    // Player-sold item in a general store: slight discount as surplus piles up
    const surplus = Math.max(0, currentStock - 1);
    stockMultiplier = Math.max(0.7, 1.0 - Math.min(0.3, surplus * 0.03));
  }

  const storeMult = shopDef.isGeneralStore ? 1.3 : 1.0;
  const baseVal = getAuthenticShopBaseValue(item);
  return Math.max(1, Math.round(baseVal * storeMult * stockMultiplier));
}

/**
 * Computes the OSRS shop sell-to-shop price for a single unit.
 * Strictly enforces sellPrice < minBuyPrice across ALL 62 shops globally
 * (ZERO cross-shop arbitrage AND ZERO same-shop infinite gold loops!).
 */
export function calcSellPrice(
  shopDef: ShopDef,
  runtime: ShopRuntimeState,
  item: ItemDef
): number {
  const authVal = getAuthenticShopBaseValue(item);
  const override = runtime.priceOverrides.get(item.id);
  const baseVal = override !== undefined ? Math.min(authVal, override) : authVal;
  let sellPrice = Math.floor(baseVal * (shopDef.isGeneralStore ? 0.4 : 0.6));

  // Cap strictly below the cheapest possible buy price in ANY shop worldwide
  const globalMinBuy = GLOBAL_MIN_SHOP_BUY_PRICE.get(item.id);
  if (globalMinBuy !== undefined) {
    const maxGlobalSell = globalMinBuy > 1 ? globalMinBuy - 1 : 0;
    if (sellPrice > maxGlobalSell) sellPrice = maxGlobalSell;
  }

  // Also cap strictly below this shop's own lowest possible buy price (covers non-stocked items sold to General Stores)
  const storeMult = shopDef.isGeneralStore ? 1.3 : 1.0;
  const localMinBuy =
    override !== undefined
      ? Math.max(1, override)
      : Math.max(1, Math.round(authVal * storeMult * 0.7));
  const maxLocalSell = localMinBuy > 1 ? localMinBuy - 1 : 0;
  if (sellPrice > maxLocalSell) sellPrice = maxLocalSell;

  return Math.max(0, sellPrice);
}

function buildShopView(world: WorldHost, shopId: string): ShopViewState | null {
  const shopDef = SHOPS[shopId];
  const runtime = world.shops.get(shopId);
  if (!shopDef || !runtime) return null;

  const items: ShopItemEntry[] = [];
  const seen = new Set<string>();

  // Base stock items first (in canonical definition order, even if temporarily 0 stock)
  for (const baseEntry of shopDef.stock) {
    const def = getItem(baseEntry.itemId);
    if (!def) continue;
    seen.add(def.id);
    const curStock = runtime.stock.get(def.id) ?? 0;
    items.push({
      itemId: def.id,
      stock: curStock,
      maxStock: baseEntry.qty,
      buyPrice: calcBuyPrice(shopDef, runtime, def, curStock),
      sellPrice: calcSellPrice(shopDef, runtime, def),
    });
  }

  // Extra player-sold items (general stores)
  for (const [itemId, curStock] of runtime.stock.entries()) {
    if (seen.has(itemId) || curStock <= 0) continue;
    const def = getItem(itemId);
    if (!def) continue;
    items.push({
      itemId: def.id,
      stock: curStock,
      maxStock: 0,
      buyPrice: calcBuyPrice(shopDef, runtime, def, curStock),
      sellPrice: calcSellPrice(shopDef, runtime, def),
    });
  }

  return {
    shopId: shopDef.id,
    name: shopDef.name,
    isGeneralStore: shopDef.isGeneralStore,
    items,
  };
}

// O(1) per-shop viewer tracking & coalesced dirty broadcast queue (zero O(N) world.players scans!)
const shopViewers = new Map<string, Set<number>>();
const dirtyShops = new Set<string>();

function addShopViewer(shopId: string, playerId: number): void {
  let set = shopViewers.get(shopId);
  if (!set) {
    set = new Set<number>();
    shopViewers.set(shopId, set);
  }
  set.add(playerId);
}

function removeShopViewer(shopId: string, playerId: number): void {
  const set = shopViewers.get(shopId);
  if (!set) return;
  set.delete(playerId);
  if (set.size === 0) {
    shopViewers.delete(shopId);
  }
}

function broadcastShopView(
  world: WorldHost,
  shopId: string,
  immediateActor?: ServerPlayer
): void {
  const viewers = shopViewers.get(shopId);
  if (!viewers || viewers.size === 0) {
    if (immediateActor && immediateActor.openShopId === shopId) {
      const view = buildShopView(world, shopId);
      if (view) world.sendJson(immediateActor, { t: 'shop_open', shop: view });
    }
    return;
  }

  // If called from an interactive buy/sell with many concurrent shoppers, send immediately
  // to the acting player and coalesce observer updates to once per tick in tickShops()!
  if (immediateActor && viewers.size > 4) {
    const view = buildShopView(world, shopId);
    if (view && immediateActor.openShopId === shopId) {
      world.sendJson(immediateActor, { t: 'shop_open', shop: view });
    }
    dirtyShops.add(shopId);
    return;
  }

  const view = buildShopView(world, shopId);
  if (!view) return;
  for (const pid of viewers) {
    const p = world.getPlayerById(pid);
    if (!p || p.openShopId !== shopId) {
      viewers.delete(pid);
      continue;
    }
    world.sendJson(p, { t: 'shop_open', shop: view });
  }
  if (viewers.size === 0) {
    shopViewers.delete(shopId);
  }
}

function countMatchingInventory(
  player: ServerPlayer,
  itemId: string,
  noted: boolean
): number {
  let total = 0;
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && s.itemId === itemId && Boolean(s.noted) === noted && s.qty > 0) {
      total += s.qty;
    }
  }
  return total;
}

function removeMatchingInventory(
  player: ServerPlayer,
  itemId: string,
  noted: boolean,
  qty: number,
  preferredSlot: number
): number {
  let remaining = Math.floor(qty);
  const takeFrom = (idx: number): void => {
    if (remaining <= 0 || idx < 0 || idx >= INVENTORY_SIZE) return;
    const s = player.inventory[idx];
    if (!s || s.itemId !== itemId || Boolean(s.noted) !== noted || s.qty <= 0) return;
    const take = Math.min(remaining, s.qty);
    s.qty -= take;
    remaining -= take;
    if (s.qty <= 0) player.inventory[idx] = null;
  };

  takeFrom(preferredSlot);
  for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
    if (i === preferredSlot) continue;
    takeFrom(i);
  }
  return Math.floor(qty) - remaining;
}

/**
 * Initializes all 13 NPC shops into `world.shops` from `SHOPS` in `shared/items.ts`.
 */
export function initShops(world: WorldHost): void {
  recomputeGlobalMinShopPrices();
  for (const shopDef of Object.values(SHOPS)) {
    const stock = new Map<string, number>();
    const baseStock = new Map<string, number>();
    const priceOverrides = new Map<string, number>();

    for (const entry of shopDef.stock) {
      stock.set(entry.itemId, entry.qty);
      baseStock.set(entry.itemId, entry.qty);
      if (entry.priceOverride !== undefined) {
        priceOverrides.set(entry.itemId, entry.priceOverride);
      }
    }

    world.shops.set(shopDef.id, {
      shopId: shopDef.id,
      stock,
      baseStock,
      priceOverrides,
      lastRestockTick: world.tick,
    });
  }
}

/**
 * Opens an NPC shop for `player`, enforcing Quest Point requirements (e.g., Champions' Guild >= 6 QP).
 */
export function openShop(
  world: WorldHost,
  player: ServerPlayer,
  shopId: string
): void {
  if (player.dead) return;
  if (player.activeTradeId) {
    world.addChat(player, 'Finish your trade before shopping.');
    return;
  }

  const shopDef = SHOPS[shopId];
  if (!shopDef) return;

  if (!isNearShopNpc(world, player, shopId, DEFAULT_INTERACT_REACH)) {
    world.addChat(player, 'You need to be closer to the shopkeeper.');
    return;
  }

  if (!world.shops.has(shopId)) {
    initShops(world);
  }

  // Authentic Oziach gate: STRICTLY requires Dragon Slayer completion (NO QP bypass!)
  if (shopId === 'oziach_armour') {
    if ((player.quests.dragon_slayer ?? 0) < 5) {
      world.addChat(
        player,
        'You must complete the Dragon Slayer quest before Oziach will sell you Rune Platebodies and Green Dragonhide!'
      );
      return;
    }
  } else {
    const isChampionsGuildShop =
      shopId === 'champions_guild' ||
      shopId === 'scavvo_rune' ||
      shopId === 'scavvo_rune_store' ||
      shopId === 'valaine_champions';
    const requiredQp = isChampionsGuildShop
      ? Math.min(32, MAX_QUEST_POINTS)
      : shopDef.reqQuestPoints;
    if (requiredQp !== undefined && player.questPoints < requiredQp) {
      if (isChampionsGuildShop) {
        world.addChat(
          player,
          `You need at least ${requiredQp} Quest Points to trade at the Champions' Guild.`
        );
      } else {
        world.addChat(
          player,
          `You need at least ${requiredQp} Quest Points to trade at ${shopDef.name}.`
        );
      }
      return;
    }
  }

  world.clearPlayerActions(player);
  if (player.bankOpen) {
    player.bankOpen = false;
    world.sendJson(player, { t: 'bank_close' });
  }
  if (player.geOpen) {
    player.geOpen = false;
  }
  if (player.activeDialogue) {
    world.sendDialogue(player, null);
  }

  if (player.openShopId && player.openShopId !== shopId) {
    removeShopViewer(player.openShopId, player.id);
  }
  player.openShopId = shopId;
  addShopViewer(shopId, player.id);
  const view = buildShopView(world, shopId);
  if (view) {
    world.sendJson(player, { t: 'shop_open', shop: view });
  }
}

/**
 * Closes `player`'s currently open shop interface.
 */
export function closeShop(world: WorldHost, player: ServerPlayer): void {
  if (!player.openShopId) return;
  removeShopViewer(player.openShopId, player.id);
  player.openShopId = null;
  world.sendJson(player, { t: 'shop_close' });
}

function ensureShopReady(
  world: WorldHost,
  player: ServerPlayer,
  shopId: string
): boolean {
  if (player.dead || !player.openShopId || player.openShopId !== shopId) {
    return false;
  }
  if (player.activeTradeId) {
    closeShop(world, player);
    world.addChat(player, 'You cannot use a shop while in a trade.');
    return false;
  }
  if (!isNearShopNpc(world, player, shopId, DEFAULT_INTERACT_REACH)) {
    closeShop(world, player);
    world.addChat(player, 'You are too far away from the shopkeeper.');
    return false;
  }
  return true;
}

/**
 * Handles all C2S shop messages. Returns true if consumed.
 */
export function handleShopMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'close_modal') {
    if (player.openShopId) {
      closeShop(world, player);
      return true;
    }
    return false;
  }

  switch (msg.t) {
    case 'shop_buy': {
      if (typeof msg.shopId !== 'string' || !ensureShopReady(world, player, msg.shopId)) {
        return true;
      }
      const shopDef = SHOPS[msg.shopId];
      const runtime = world.shops.get(msg.shopId);
      if (!shopDef || !runtime) return true;

      const def = getItem(msg.itemId);
      if (!def) return true;

      if (!isValidPositiveInt32(msg.qty)) return true;
      const requested = msg.qty;

      const startingStock = runtime.stock.get(def.id) ?? 0;
      if (startingStock <= 0) {
        world.addChat(player, 'That item is currently out of stock.');
        return true;
      }

      const coinsAvailable = world.countItem(player, 'coins');
      const freeSlots = world.freeInventorySlots(player);

      const stackInfo = def.stackable
        ? getInventoryStackHeadroom(player, def.id, false)
        : { hasStack: false, existingQty: 0, headroom: 0 };

      const maxPerAction = def.stackable ? MAX_SHOP_BUY_PER_PACKET : INVENTORY_SIZE;
      const maxAttempt = Math.min(requested, startingStock, maxPerAction);
      let bought = 0;
      let totalSpent = 0;
      let stockNow = startingStock;
      let failMsg: string | null = null;

      for (let i = 0; i < maxAttempt; i++) {
        // Space & MAX_INT32 stack overflow check
        if (def.stackable) {
          if (!stackInfo.hasStack && freeSlots < 1) {
            failMsg = 'Not enough inventory space.';
            break;
          }
          if (bought + 1 > stackInfo.headroom) {
            failMsg = 'Not enough inventory space.';
            break;
          }
        } else if (bought >= freeSlots) {
          failMsg =
            bought === 0
              ? 'Not enough inventory space.'
              : "You don't have enough inventory space to buy any more.";
          break;
        }

        const unitPrice = calcBuyPrice(shopDef, runtime, def, stockNow);
        const nextTotalSpent = safeAddInt32(totalSpent, unitPrice);
        if (nextTotalSpent === null || nextTotalSpent > coinsAvailable) {
          failMsg =
            bought === 0
              ? "You don't have enough coins."
              : "You don't have enough coins to buy any more.";
          break;
        }

        bought += 1;
        totalSpent = nextTotalSpent;
        stockNow -= 1;
      }

      if (bought > 0) {
        const coinsTaken = world.removeItem(player, 'coins', totalSpent);
        if (coinsTaken < totalSpent) {
          if (coinsTaken > 0) {
            world.giveItem(player, 'coins', coinsTaken, { dropIfFull: false });
          }
          world.addChat(player, "You don't have enough coins.");
          return true;
        }

        const given = world.giveItem(player, def.id, bought, {
          noted: false,
          dropIfFull: false,
        });

        if (given < bought) {
          // Refund proportional un-received items safely
          const ungiven = bought - given;
          stockNow += ungiven;
          const approxRefund = Math.floor((totalSpent * ungiven) / bought);
          if (approxRefund > 0) {
            world.giveItem(player, 'coins', approxRefund, { dropIfFull: false });
          }
        }

        if (stockNow <= 0 && !runtime.baseStock.has(def.id)) {
          runtime.stock.delete(def.id);
        } else {
          runtime.stock.set(def.id, Math.max(0, stockNow));
        }

        world.recalcWeight(player);
        world.sendInventory(player);
        world.sendSfx(player, 'coins');
        world.savePlayerDirty(player);
        broadcastShopView(world, shopDef.id, player);
      }

      if (failMsg) {
        world.addChat(player, failMsg);
      }
      return true;
    }

    case 'shop_sell': {
      if (typeof msg.shopId !== 'string' || !ensureShopReady(world, player, msg.shopId)) {
        return true;
      }
      const shopDef = SHOPS[msg.shopId];
      const runtime = world.shops.get(msg.shopId);
      if (!shopDef || !runtime) return true;

      if (!isValidSlot(msg.invSlot, INVENTORY_SIZE)) return true;
      const invSlot = msg.invSlot;

      const stack = player.inventory[invSlot];
      if (!stack || !isValidPositiveInt32(stack.qty)) return true;

      const def = getItem(stack.itemId);
      if (!def) return true;

      if (def.id === 'coins' || !def.tradeable) {
        world.addChat(player, "You can't sell this item to a shop.");
        return true;
      }

      if (!shopDef.isGeneralStore && !runtime.baseStock.has(def.id)) {
        world.addChat(player, "You can't sell this item to this shop.");
        return true;
      }

      if (!runtime.stock.has(def.id) && runtime.stock.size >= MAX_SHOP_DISTINCT_ITEMS) {
        world.addChat(player, 'The shop is currently full.');
        return true;
      }

      if (!isValidPositiveInt32(msg.qty)) return true;
      const requested = msg.qty;

      const isNoted = Boolean(stack.noted);
      const ownedMatching = Math.min(
        MAX_STACK,
        countMatchingInventory(player, def.id, isNoted)
      );
      if (ownedMatching <= 0) return true;

      let toSell = Math.min(requested, ownedMatching);
      const unitSellPrice = calcSellPrice(shopDef, runtime, def);

      // Guard against coin stack overflow (unitSellPrice may be 0 for 1 gp items to eliminate break-even loops)
      const coinInfo = getInventoryStackHeadroom(player, 'coins', false);
      if (unitSellPrice > 0) {
        const maxSellByCoins = Math.floor(coinInfo.headroom / unitSellPrice);
        if (maxSellByCoins <= 0) {
          world.addChat(player, 'You cannot hold any more coins.');
          return true;
        }
        toSell = Math.min(toSell, maxSellByCoins);
      }

      // Guard against shop stock overflow
      const prevStock = runtime.stock.get(def.id) ?? 0;
      const maxShopHeadroom = Math.max(0, MAX_STACK - prevStock);
      if (maxShopHeadroom <= 0) {
        world.addChat(player, 'The shop already has maximum stock of that item.');
        return true;
      }
      toSell = Math.min(toSell, maxShopHeadroom);

      // Check inventory space for coins if player earns >= 1 gp and doesn't already have a coins stack
      const freeSlots = world.freeInventorySlots(player);
      const willFreeSlot = (!def.stackable && !isNoted) || toSell >= stack.qty;
      if (unitSellPrice > 0 && !coinInfo.hasStack && freeSlots < 1 && !willFreeSlot) {
        world.addChat(player, 'Not enough inventory space for the coins.');
        return true;
      }

      const removed = removeMatchingInventory(player, def.id, isNoted, toSell, invSlot);
      if (removed <= 0) return true;

      const totalEarned = removed * unitSellPrice;
      if (totalEarned > 0) {
        if (safeAddInt32(coinInfo.existingQty, totalEarned) === null) {
          // Defensive rollback (should never trigger due to maxSellByCoins guard)
          world.giveItem(player, def.id, removed, { noted: isNoted, dropIfFull: true });
          world.addChat(player, 'You cannot hold any more coins.');
          return true;
        }
        world.giveItem(player, 'coins', totalEarned, { noted: false, dropIfFull: false });
      }

      runtime.stock.set(def.id, Math.min(MAX_STACK, prevStock + removed));

      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendSfx(player, 'coins');
      world.savePlayerDirty(player);
      broadcastShopView(world, shopDef.id, player);
      return true;
    }

    case 'shop_value': {
      if (typeof msg.shopId !== 'string' || !ensureShopReady(world, player, msg.shopId)) {
        return true;
      }
      const shopDef = SHOPS[msg.shopId];
      const runtime = world.shops.get(msg.shopId);
      if (!shopDef || !runtime) return true;

      if (msg.invSlot !== undefined) {
        if (!isValidSlot(msg.invSlot, INVENTORY_SIZE)) return true;
        const stack = player.inventory[msg.invSlot];
        if (!stack) return true;
        const def = getItem(stack.itemId);
        if (!def) return true;
        if (
          def.id === 'coins' ||
          !def.tradeable ||
          (!shopDef.isGeneralStore && !runtime.baseStock.has(def.id))
        ) {
          world.addChat(player, "You can't sell this item to this shop.");
          return true;
        }
        const sellPrice = calcSellPrice(shopDef, runtime, def);
        world.addChat(
          player,
          `${def.name}: shop will buy for ${sellPrice.toLocaleString()} coins.`
        );
        return true;
      }

      if (typeof msg.itemId === 'string') {
        const def = getItem(msg.itemId);
        if (!def) return true;
        const curStock = runtime.stock.get(def.id) ?? 0;
        const buyPrice = calcBuyPrice(shopDef, runtime, def, curStock);
        world.addChat(
          player,
          `${def.name}: currently costs ${buyPrice.toLocaleString()} coins.`
        );
        return true;
      }
      return true;
    }

    default:
      return false;
  }
}

/**
 * Restocks/decays every shop gradually (+/-1 toward baseStock) every 50 ticks (30 seconds),
 * removing extra general-store items once stock reaches 0.
 */
export function tickShops(world: WorldHost): void {
  // Flush coalesced observer updates for hot shops (max 1 build + send per shop per tick!)
  if (dirtyShops.size > 0) {
    for (const shopId of dirtyShops) {
      const viewers = shopViewers.get(shopId);
      if (!viewers || viewers.size === 0) continue;
      const view = buildShopView(world, shopId);
      if (!view) continue;
      for (const pid of viewers) {
        const p = world.getPlayerById(pid);
        if (!p || p.openShopId !== shopId) {
          viewers.delete(pid);
          continue;
        }
        world.sendJson(p, { t: 'shop_open', shop: view });
      }
      if (viewers.size === 0) shopViewers.delete(shopId);
    }
    dirtyShops.clear();
  }

  for (const [shopId, runtime] of world.shops.entries()) {
    if (world.tick - runtime.lastRestockTick < SHOP_RESTOCK_INTERVAL_TICKS) {
      continue;
    }
    runtime.lastRestockTick = world.tick;
    let changed = false;

    for (const [itemId, baseQty] of runtime.baseStock.entries()) {
      const curQty = runtime.stock.get(itemId) ?? 0;
      if (curQty < baseQty) {
        runtime.stock.set(itemId, curQty + 1);
        changed = true;
      } else if (curQty > baseQty) {
        runtime.stock.set(itemId, curQty - 1);
        changed = true;
      }
    }

    for (const [itemId, curQty] of runtime.stock.entries()) {
      if (runtime.baseStock.has(itemId)) continue;
      if (curQty <= 1) {
        runtime.stock.delete(itemId);
        changed = true;
      } else {
        runtime.stock.set(itemId, curQty - 1);
        changed = true;
      }
    }

    if (changed && shopViewers.has(shopId)) {
      broadcastShopView(world, shopId);
    }
  }
}
