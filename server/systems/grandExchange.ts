// Authoritative 6-Slot Grand Exchange Order Book (FIFO Double-Auction, SQLite Escrow & NPC Baseline Liquidity)

import {
  GE_SLOTS,
  GeOfferState,
  INVENTORY_SIZE,
} from '../../shared/types.js';
import { ALL_ITEMS, getItem } from '../../shared/items.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { GeOfferRow, ServerPlayer, WorldHost } from '../types.js';
import { depositItemToBank } from './banking.js';
import {
  DEFAULT_INTERACT_REACH,
  MAX_INT32,
  getInventoryStackHeadroom,
  isNearGrandExchange,
  isValidPositiveInt32,
  isValidSlot,
  safeAddInt32,
  safeMulInt32,
} from './security.js';

const MAX_STACK = MAX_INT32;
const NPC_LIQUIDITY_WAIT_TICKS = 5; // 3 seconds (5 * 600ms)
const NPC_LIQUIDITY_WAIT_MS = 3000;
const MAX_GE_OFFERS_PER_TICK = 64; // Bounded batch per 5-tick cycle (prevents SQLite stalls!)

// Precomputed tradeable item search index (zero ALL_ITEMS.filter / toLowerCase churn per keystroke!)
const TRADEABLE_SEARCH_INDEX = ALL_ITEMS.filter(
  (i) => i.tradeable && i.id !== 'coins'
).map((item) => ({
  itemId: item.id,
  name: item.name,
  nameLower: item.name.toLowerCase(),
  idLower: item.id.toLowerCase(),
}));

// O(1) online accountId -> playerId index & active ephemeral GE player set (zero O(10,000) scans!)
const onlineAccountToPlayer = new WeakMap<WorldHost, Map<number, number>>();
const ephemeralGePlayers = new WeakMap<WorldHost, Set<number>>();
const worldGuidePriceCache = new WeakMap<WorldHost, Record<string, number>>();
const worldHasActiveDbOffers = new WeakMap<WorldHost, boolean>();
const worldGeRoundRobinOffset = new WeakMap<WorldHost, number>();

function getOnlineAccountMap(world: WorldHost): Map<number, number> {
  let map = onlineAccountToPlayer.get(world);
  if (!map) {
    map = new Map<number, number>();
    onlineAccountToPlayer.set(world, map);
  }
  return map;
}

function getEphemeralGeSet(world: WorldHost): Set<number> {
  let set = ephemeralGePlayers.get(world);
  if (!set) {
    set = new Set<number>();
    ephemeralGePlayers.set(world, set);
  }
  return set;
}

export function registerOnlineAccount(world: WorldHost, player: ServerPlayer): void {
  if (!player.ephemeral && !player.isBot && player.accountId > 0) {
    getOnlineAccountMap(world).set(player.accountId, player.id);
  }
}

export function unregisterOnlineAccount(world: WorldHost, player: ServerPlayer): void {
  if (player.accountId > 0) {
    const map = onlineAccountToPlayer.get(world);
    if (map && map.get(player.accountId) === player.id) {
      map.delete(player.accountId);
    }
  }
  ephemeralGePlayers.get(world)?.delete(player.id);
}

function getCachedGuidePrices(world: WorldHost): Record<string, number> {
  let cache = worldGuidePriceCache.get(world);
  if (!cache) {
    cache = world.db.getAllGuidePrices();
    worldGuidePriceCache.set(world, cache);
  }
  return cache;
}

function getCachedGuidePrice(world: WorldHost, itemId: string): number {
  const cache = getCachedGuidePrices(world);
  const existing = cache[itemId];
  if (existing !== undefined) return existing;
  const fresh = world.db.getGuidePrice(itemId);
  cache[itemId] = fresh;
  return fresh;
}

function recordGuidePriceTrade(
  world: WorldHost,
  itemId: string,
  execPrice: number,
  fillQty: number
): void {
  world.db.updateGuidePrice(itemId, execPrice, fillQty);
  const cache = worldGuidePriceCache.get(world);
  if (cache) {
    cache[itemId] = world.db.getGuidePrice(itemId);
  }
}

// Per-world tick tracking so both real-time servers and fast synchronous tick tests honor the 5-tick wait
const worldOfferPlacedTicks = new WeakMap<WorldHost, Map<number, number>>();
const ephemeralPlacedTicks = new WeakMap<ServerPlayer, Map<number, number>>();

function getOfferPlacedMap(world: WorldHost): Map<number, number> {
  let map = worldOfferPlacedTicks.get(world);
  if (!map) {
    map = new Map<number, number>();
    worldOfferPlacedTicks.set(world, map);
  }
  return map;
}

function getEphemeralTickMap(player: ServerPlayer): Map<number, number> {
  let map = ephemeralPlacedTicks.get(player);
  if (!map) {
    map = new Map<number, number>();
    ephemeralPlacedTicks.set(player, map);
  }
  return map;
}

function isDbBacked(player: ServerPlayer): boolean {
  return !player.ephemeral && !player.isBot && player.accountId > 0;
}

function createEmptySlot(slot: number): GeOfferState {
  return {
    slot,
    side: 'BUY',
    status: 'EMPTY',
    itemId: '',
    qtyTotal: 0,
    qtyFilled: 0,
    limitPrice: 0,
    coinsEscrowed: 0,
    collectItemId: null,
    collectItemQty: 0,
    collectCoins: 0,
  };
}

function ensureSixSlots(slots: GeOfferState[]): GeOfferState[] {
  const out: GeOfferState[] = [];
  for (let i = 0; i < GE_SLOTS; i++) {
    const existing = slots[i];
    if (existing && existing.slot === i) {
      out.push(existing);
    } else {
      out.push(createEmptySlot(i));
    }
  }
  return out;
}

function findOnlinePlayerByAccountId(
  world: WorldHost,
  accountId: number
): ServerPlayer | undefined {
  const map = onlineAccountToPlayer.get(world);
  if (map) {
    const pid = map.get(accountId);
    if (pid !== undefined) {
      const p = world.getPlayerById(pid);
      if (p && p.accountId === accountId && !p.ephemeral && !p.isBot) {
        return p;
      }
      map.delete(accountId);
    }
    return undefined;
  }
  // Fallback if registerOnlineAccount hasn't populated this world instance yet
  for (const p of world.players.values()) {
    if (p.accountId === accountId && !p.ephemeral && !p.isBot) {
      return p;
    }
  }
  return undefined;
}

function sendGeState(world: WorldHost, player: ServerPlayer): void {
  if (isDbBacked(player)) {
    player.geOffers = world.db.loadGeOffersForAccount(player.accountId);
  } else {
    player.geOffers = ensureSixSlots(player.geOffers);
  }
  world.sendJson(player, {
    t: 'ge_state',
    slots: player.geOffers,
    guidePrices: getCachedGuidePrices(world),
  });
}

function countInventoryAnyNoted(player: ServerPlayer, itemId: string): number {
  let total = 0;
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && s.itemId === itemId && s.qty > 0) {
      total += s.qty;
    }
  }
  return total;
}

/**
 * Removes exact `qty` of `itemId` from inventory across both unnoted and noted slots.
 * Returns exact quantity removed.
 */
function removeInventoryAnyNoted(
  player: ServerPlayer,
  itemId: string,
  qty: number
): number {
  let remaining = Math.floor(qty);
  if (remaining <= 0) return 0;

  // Pass 1: unnoted slots
  for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
    const s = player.inventory[i];
    if (!s || s.itemId !== itemId || s.noted || s.qty <= 0) continue;
    const take = Math.min(remaining, s.qty);
    s.qty -= take;
    remaining -= take;
    if (s.qty <= 0) player.inventory[i] = null;
  }

  // Pass 2: noted slots
  for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
    const s = player.inventory[i];
    if (!s || s.itemId !== itemId || !s.noted || s.qty <= 0) continue;
    const take = Math.min(remaining, s.qty);
    s.qty -= take;
    remaining -= take;
    if (s.qty <= 0) player.inventory[i] = null;
  }

  return Math.floor(qty) - remaining;
}

function finalizeOrDeleteDbOffer(world: WorldHost, offerId: number, now: number): void {
  const sqlite = world.db.sqlite;
  const ref = sqlite
    .prepare<{ c: number }, [number, number]>(
      `SELECT 1 AS c FROM ge_transactions WHERE buy_offer = ? OR sell_offer = ? LIMIT 1`
    )
    .get(offerId, offerId);

  if (!ref) {
    sqlite.prepare(`DELETE FROM ge_offers WHERE offer_id = ?`).run(offerId);
  } else {
    // Keep audit row for ge_transactions FK integrity; loadGeOffersForAccount treats it as EMPTY
    sqlite
      .prepare(
        `UPDATE ge_offers
         SET coins_escrowed = 0,
             collect_item_id = NULL,
             collect_item_qty = 0,
             collect_coins = 0,
             updated_at = ?
         WHERE offer_id = ?`
      )
      .run(now, offerId);
  }
  getOfferPlacedMap(world).delete(offerId);
}

interface MatchNotification {
  accountId: number;
  side: 'BUY' | 'SELL';
  itemId: string;
  filledNow: number;
  qtyFilled: number;
  qtyTotal: number;
  completed: boolean;
}

function dispatchNotifications(
  world: WorldHost,
  notifications: readonly MatchNotification[]
): void {
  const notifiedPlayers = new Set<number>();
  for (const n of notifications) {
    const p = findOnlinePlayerByAccountId(world, n.accountId);
    if (!p) continue;
    const itemName = getItem(n.itemId)?.name ?? n.itemId;
    const verb = n.side === 'BUY' ? 'bought' : 'sold';
    if (n.completed) {
      world.addChat(
        p,
        `Grand Exchange: Finished ${n.side === 'BUY' ? 'buying' : 'selling'} ${n.qtyTotal} x ${itemName}!`
      );
    } else {
      world.addChat(
        p,
        `Grand Exchange: ${verb === 'bought' ? 'Bought' : 'Sold'} ${n.filledNow} x ${itemName} (${n.qtyFilled}/${n.qtyTotal}).`
      );
    }
    notifiedPlayers.add(p.id);
  }

  for (const pid of notifiedPlayers) {
    const p = world.getPlayerById(pid);
    if (!p) continue;
    p.geOffers = world.db.loadGeOffersForAccount(p.accountId);
    if (p.geOpen) {
      world.sendJson(p, {
        t: 'ge_state',
        slots: p.geOffers,
        guidePrices: getCachedGuidePrices(world),
      });
    }
  }
}

/**
 * Runs continuous FIFO price-time priority matching for a newly placed (or resting) DB offer.
 * Executes inside an atomic SQLite transaction and returns player notifications to emit.
 */
function matchDbOffer(world: WorldHost, offerId: number): MatchNotification[] {
  const sqlite = world.db.sqlite;
  const notifications: MatchNotification[] = [];

  const stmtGetOffer = sqlite.prepare<GeOfferRow, [number]>(
    `SELECT * FROM ge_offers WHERE offer_id = ?`
  );
  const stmtRestingSells = sqlite.prepare<GeOfferRow, [string, number, number]>(
    `SELECT * FROM ge_offers
     WHERE item_id = ?
       AND side = 'SELL'
       AND status = 'ACTIVE'
       AND account_id != ?
       AND limit_price <= ?
       AND qty_filled < qty_total
     ORDER BY limit_price ASC, created_at ASC, offer_id ASC`
  );
  const stmtRestingBuys = sqlite.prepare<GeOfferRow, [string, number, number]>(
    `SELECT * FROM ge_offers
     WHERE item_id = ?
       AND side = 'BUY'
       AND status = 'ACTIVE'
       AND account_id != ?
       AND limit_price >= ?
       AND qty_filled < qty_total
     ORDER BY limit_price DESC, created_at ASC, offer_id ASC`
  );
  const stmtUpdateOffer = sqlite.prepare(
    `UPDATE ge_offers
     SET qty_filled = ?,
         coins_escrowed = ?,
         collect_item_id = ?,
         collect_item_qty = ?,
         collect_coins = ?,
         status = ?,
         updated_at = ?
     WHERE offer_id = ?`
  );
  const stmtInsertTx = sqlite.prepare(
    `INSERT INTO ge_transactions (buy_offer, sell_offer, item_id, qty, exec_price, executed_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  const runMatchTx = sqlite.transaction(() => {
    const incoming = stmtGetOffer.get(offerId);
    if (!incoming || incoming.status !== 'ACTIVE') return;

    let incomingFilled = incoming.qty_filled;
    let incomingEscrow = incoming.coins_escrowed;
    let incomingCollectItemQty = incoming.collect_item_qty;
    let incomingCollectCoins = incoming.collect_coins;
    let totalFilledForIncoming = 0;

    const remaining = (): number => incoming.qty_total - incomingFilled;
    const now = Date.now();

    if (incoming.side === 'BUY') {
      const restingSells = stmtRestingSells.all(
        incoming.item_id,
        incoming.account_id,
        incoming.limit_price
      );

      for (const sell of restingSells) {
        if (remaining() <= 0) break;
        const sellRem = sell.qty_total - sell.qty_filled;
        if (sellRem <= 0) continue;

        const fillQty = Math.min(remaining(), sellRem);
        const execPrice = sell.limit_price; // Resting order's price
        const escrowUsed = incoming.limit_price * fillQty;
        const execTotal = execPrice * fillQty;
        const priceImprovementRefund = (incoming.limit_price - execPrice) * fillQty;

        // Guard both counterparties' collection boxes against 32-bit overflow
        const nextSellCoins = safeAddInt32(sell.collect_coins, execTotal);
        const nextIncomingItems = safeAddInt32(incomingCollectItemQty, fillQty);
        const nextIncomingCoins = safeAddInt32(incomingCollectCoins, priceImprovementRefund);
        if (
          nextSellCoins === null ||
          nextIncomingItems === null ||
          nextIncomingCoins === null
        ) {
          continue;
        }

        incomingFilled += fillQty;
        incomingEscrow = Math.max(0, incomingEscrow - escrowUsed);
        incomingCollectItemQty = nextIncomingItems;
        incomingCollectCoins = nextIncomingCoins;
        totalFilledForIncoming += fillQty;

        const sellNewFilled = sell.qty_filled + fillQty;
        const sellCompleted = sellNewFilled >= sell.qty_total;
        const sellNewStatus = sellCompleted ? 'COMPLETED' : 'ACTIVE';

        stmtUpdateOffer.run(
          sellNewFilled,
          sell.coins_escrowed,
          sell.collect_item_id ?? sell.item_id,
          sell.collect_item_qty,
          nextSellCoins,
          sellNewStatus,
          now,
          sell.offer_id
        );

        stmtInsertTx.run(
          incoming.offer_id,
          sell.offer_id,
          incoming.item_id,
          fillQty,
          execPrice,
          now
        );
        recordGuidePriceTrade(world, incoming.item_id, execPrice, fillQty);

        if (sellCompleted) {
          getOfferPlacedMap(world).delete(sell.offer_id);
        }

        notifications.push({
          accountId: sell.account_id,
          side: 'SELL',
          itemId: sell.item_id,
          filledNow: fillQty,
          qtyFilled: sellNewFilled,
          qtyTotal: sell.qty_total,
          completed: sellCompleted,
        });
      }

      if (totalFilledForIncoming > 0) {
        const buyCompleted = incomingFilled >= incoming.qty_total;
        stmtUpdateOffer.run(
          incomingFilled,
          incomingEscrow,
          incoming.item_id,
          incomingCollectItemQty,
          incomingCollectCoins,
          buyCompleted ? 'COMPLETED' : 'ACTIVE',
          now,
          incoming.offer_id
        );
        if (buyCompleted) {
          getOfferPlacedMap(world).delete(incoming.offer_id);
        }
        notifications.push({
          accountId: incoming.account_id,
          side: 'BUY',
          itemId: incoming.item_id,
          filledNow: totalFilledForIncoming,
          qtyFilled: incomingFilled,
          qtyTotal: incoming.qty_total,
          completed: buyCompleted,
        });
      }
    } else {
      // Incoming SELL matches resting BUYs sorted limit_price DESC, created_at ASC
      const restingBuys = stmtRestingBuys.all(
        incoming.item_id,
        incoming.account_id,
        incoming.limit_price
      );

      for (const buy of restingBuys) {
        if (remaining() <= 0) break;
        const buyRem = buy.qty_total - buy.qty_filled;
        if (buyRem <= 0) continue;

        const fillQty = Math.min(remaining(), buyRem);
        const execPrice = buy.limit_price; // Resting order's price (seller gets bonus if buyer bid higher!)
        const execTotal = safeMulInt32(execPrice, fillQty);
        if (execTotal === null) continue;

        const nextIncomingCoins = safeAddInt32(incomingCollectCoins, execTotal);
        const nextBuyItems = safeAddInt32(buy.collect_item_qty, fillQty);
        if (nextIncomingCoins === null || nextBuyItems === null) continue;

        incomingFilled += fillQty;
        incomingCollectCoins = nextIncomingCoins;
        totalFilledForIncoming += fillQty;

        const buyNewFilled = buy.qty_filled + fillQty;
        const buyNewEscrow = Math.max(0, buy.coins_escrowed - execTotal);
        const buyCompleted = buyNewFilled >= buy.qty_total;
        const buyNewStatus = buyCompleted ? 'COMPLETED' : 'ACTIVE';

        stmtUpdateOffer.run(
          buyNewFilled,
          buyNewEscrow,
          buy.item_id,
          nextBuyItems,
          buy.collect_coins,
          buyNewStatus,
          now,
          buy.offer_id
        );

        stmtInsertTx.run(
          buy.offer_id,
          incoming.offer_id,
          incoming.item_id,
          fillQty,
          execPrice,
          now
        );
        recordGuidePriceTrade(world, incoming.item_id, execPrice, fillQty);

        if (buyCompleted) {
          getOfferPlacedMap(world).delete(buy.offer_id);
        }

        notifications.push({
          accountId: buy.account_id,
          side: 'BUY',
          itemId: buy.item_id,
          filledNow: fillQty,
          qtyFilled: buyNewFilled,
          qtyTotal: buy.qty_total,
          completed: buyCompleted,
        });
      }

      if (totalFilledForIncoming > 0) {
        const sellCompleted = incomingFilled >= incoming.qty_total;
        stmtUpdateOffer.run(
          incomingFilled,
          incomingEscrow,
          incoming.collect_item_id ?? incoming.item_id,
          incomingCollectItemQty,
          incomingCollectCoins,
          sellCompleted ? 'COMPLETED' : 'ACTIVE',
          now,
          incoming.offer_id
        );
        if (sellCompleted) {
          getOfferPlacedMap(world).delete(incoming.offer_id);
        }
        notifications.push({
          accountId: incoming.account_id,
          side: 'SELL',
          itemId: incoming.item_id,
          filledNow: totalFilledForIncoming,
          qtyFilled: incomingFilled,
          qtyTotal: incoming.qty_total,
          completed: sellCompleted,
        });
      }
    }
  });

  runMatchTx();
  return notifications;
}

/**
 * Fuzzy scoring for Grand Exchange item search.
 */
function scoreSearchMatch(query: string, nameLower: string, idLower: string): number {
  if (nameLower === query || idLower === query) return 100;
  if (nameLower.startsWith(query)) return 85;
  const words = nameLower.split(/\s+/);
  if (words.some((w) => w.startsWith(query))) return 70;
  if (nameLower.includes(query) || idLower.includes(query)) return 55;

  const tokens = query.split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length > 1 && tokens.every((t) => nameLower.includes(t) || idLower.includes(t))) {
    return 45;
  }

  // Fuzzy ordered subsequence check
  let qi = 0;
  for (let i = 0; i < nameLower.length && qi < query.length; i++) {
    if (nameLower[i] === query[qi]) qi++;
  }
  if (qi === query.length) {
    return Math.max(1, 25 - Math.floor((nameLower.length - query.length) / 3));
  }

  return 0;
}

/**
 * Ensures Grand Exchange SQLite tables & baseline guide prices exist.
 */
export function initGrandExchange(world: WorldHost): void {
  const sqlite = world.db.sqlite;
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ge_offers (
      offer_id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id       INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      slot             INTEGER NOT NULL CHECK(slot >= 0 AND slot < 6),
      side             TEXT NOT NULL CHECK(side IN ('BUY', 'SELL')),
      item_id          TEXT NOT NULL,
      qty_total        INTEGER NOT NULL CHECK(qty_total > 0),
      qty_filled       INTEGER NOT NULL DEFAULT 0,
      limit_price      INTEGER NOT NULL CHECK(limit_price > 0),
      coins_escrowed   INTEGER NOT NULL DEFAULT 0,
      collect_item_id  TEXT DEFAULT NULL,
      collect_item_qty INTEGER NOT NULL DEFAULT 0,
      collect_coins    INTEGER NOT NULL DEFAULT 0,
      status           TEXT NOT NULL CHECK(status IN ('ACTIVE','COMPLETED','CANCELLED')),
      created_at       INTEGER NOT NULL,
      updated_at       INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ge_book ON ge_offers(item_id, side, status, limit_price, created_at);
    CREATE INDEX IF NOT EXISTS idx_ge_account ON ge_offers(account_id, slot);

    CREATE TABLE IF NOT EXISTS ge_transactions (
      tx_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      buy_offer   INTEGER NOT NULL REFERENCES ge_offers(offer_id),
      sell_offer  INTEGER NOT NULL REFERENCES ge_offers(offer_id),
      item_id     TEXT NOT NULL,
      qty         INTEGER NOT NULL,
      exec_price  INTEGER NOT NULL,
      executed_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ge_guide_prices (
      item_id      TEXT PRIMARY KEY,
      guide_price  INTEGER NOT NULL,
      volume_24h   INTEGER NOT NULL DEFAULT 0,
      updated_at   INTEGER NOT NULL
    );
  `);

  const seedStmt = sqlite.prepare(
    `INSERT OR IGNORE INTO ge_guide_prices (item_id, guide_price, volume_24h, updated_at) VALUES (?, ?, 0, ?)`
  );
  const seedTx = sqlite.transaction(() => {
    const now = Date.now();
    for (const item of ALL_ITEMS) {
      if (item.tradeable && item.id !== 'coins') {
        seedStmt.run(item.id, Math.max(1, item.value), now);
      }
    }
  });
  seedTx();
}

/**
 * Opens the Grand Exchange interface for `player`.
 */
export function openGrandExchange(world: WorldHost, player: ServerPlayer): void {
  if (player.dead) return;
  if (player.activeTradeId) {
    world.addChat(player, 'Finish your trade before using the Grand Exchange.');
    return;
  }
  if (player.tutorialStep < 25) {
    world.addChat(player, 'You must complete Tutorial Island to use the Grand Exchange.');
    return;
  }
  if (!isNearGrandExchange(world, player, DEFAULT_INTERACT_REACH)) {
    world.addChat(player, 'You must be near the Grand Exchange to do that.');
    return;
  }

  world.clearPlayerActions(player);
  if (player.bankOpen) {
    player.bankOpen = false;
    world.sendJson(player, { t: 'bank_close' });
  }
  if (player.openShopId) {
    player.openShopId = null;
    world.sendJson(player, { t: 'shop_close' });
  }
  if (player.activeDialogue) {
    world.sendDialogue(player, null);
  }

  player.geOpen = true;
  sendGeState(world, player);
}

/**
 * Closes the Grand Exchange interface for `player`.
 */
export function closeGrandExchange(world: WorldHost, player: ServerPlayer): void {
  if (!player.geOpen) return;
  player.geOpen = false;
  world.sendJson(player, { t: 'modal_close' });
}

function ensureGeReady(world: WorldHost, player: ServerPlayer): boolean {
  if (!player.geOpen || player.dead) return false;
  if (player.activeTradeId) {
    closeGrandExchange(world, player);
    world.addChat(player, 'You cannot use the Grand Exchange while in a trade.');
    return false;
  }
  if (player.tutorialStep < 25) {
    closeGrandExchange(world, player);
    world.addChat(player, 'You must complete Tutorial Island to use the Grand Exchange.');
    return false;
  }
  if (!isNearGrandExchange(world, player, DEFAULT_INTERACT_REACH)) {
    closeGrandExchange(world, player);
    world.addChat(player, 'You must be near the Grand Exchange to do that.');
    return false;
  }
  return true;
}

function calcInventoryTakeCap(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string,
  qty: number,
  noted: boolean
): number {
  if (qty <= 0) return 0;
  const def = getItem(itemId);
  if (!def) return 0;
  if (def.stackable || noted) {
    const info = getInventoryStackHeadroom(player, itemId, noted);
    if (info.hasStack) {
      return Math.min(qty, info.headroom);
    }
    return world.freeInventorySlots(player) >= 1 ? Math.min(qty, MAX_STACK) : 0;
  }
  return Math.min(qty, world.freeInventorySlots(player));
}

function collectSlotForPlayer(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  toBank: boolean,
  asNotes?: boolean
): { collectedAny: boolean; hitSpaceLimit: boolean } {
  let collectedAny = false;
  let hitSpaceLimit = false;

  if (!isDbBacked(player)) {
    player.geOffers = ensureSixSlots(player.geOffers);
    const offer = player.geOffers[slot];
    if (!offer || offer.status === 'EMPTY') {
      return { collectedAny: false, hitSpaceLimit: false };
    }
    if (offer.collectCoins <= 0 && offer.collectItemQty <= 0) {
      if (offer.status !== 'ACTIVE') {
        player.geOffers[slot] = createEmptySlot(slot);
      }
      return { collectedAny: false, hitSpaceLimit: false };
    }

    if (offer.collectCoins > 0) {
      let taken = 0;
      if (toBank) {
        taken = depositItemToBank(world, player, 'coins', offer.collectCoins);
      } else {
        const cap = calcInventoryTakeCap(world, player, 'coins', offer.collectCoins, false);
        if (cap > 0) {
          taken = world.giveItem(player, 'coins', cap, { noted: false, dropIfFull: false });
        }
      }
      if (taken > 0) {
        offer.collectCoins -= taken;
        collectedAny = true;
      }
      if (offer.collectCoins > 0) hitSpaceLimit = true;
    }

    if (offer.collectItemQty > 0 && offer.collectItemId) {
      const def = getItem(offer.collectItemId);
      if (def) {
        let taken = 0;
        if (toBank) {
          taken = depositItemToBank(world, player, def.id, offer.collectItemQty);
        } else {
          const useNote =
            !def.stackable &&
            def.noteable &&
            (asNotes === true || (asNotes !== false && offer.collectItemQty > 1));
          const cap = calcInventoryTakeCap(world, player, def.id, offer.collectItemQty, useNote);
          if (cap > 0) {
            taken = world.giveItem(player, def.id, cap, {
              noted: useNote,
              dropIfFull: false,
            });
          }
        }
        if (taken > 0) {
          offer.collectItemQty -= taken;
          collectedAny = true;
          if (offer.collectItemQty <= 0) offer.collectItemId = null;
        }
        if (offer.collectItemQty > 0) hitSpaceLimit = true;
      }
    }

    if (offer.status !== 'ACTIVE' && offer.collectCoins === 0 && offer.collectItemQty === 0) {
      player.geOffers[slot] = createEmptySlot(slot);
      getEphemeralTickMap(player).delete(slot);
    }
    return { collectedAny, hitSpaceLimit };
  }

  const sqlite = world.db.sqlite;
  const row = sqlite
    .prepare<GeOfferRow, [number, number]>(
      `SELECT * FROM ge_offers
       WHERE account_id = ?
         AND slot = ?
         AND (status = 'ACTIVE' OR collect_item_qty > 0 OR collect_coins > 0)
       ORDER BY offer_id DESC
       LIMIT 1`
    )
    .get(player.accountId, slot);

  if (!row) return { collectedAny: false, hitSpaceLimit: false };

  let remCoins = row.collect_coins;
  let remItemQty = row.collect_item_qty;
  let remItemId = row.collect_item_id;
  let coinsToCredit = 0;
  let itemsToCredit = 0;
  let itemCreditId: string | null = null;
  let itemCreditNote = false;

  // Phase 1: Compute exact collectable quantities respecting MAX_INT32 headroom & inventory/bank capacity
  if (remCoins > 0) {
    if (toBank) {
      const existingBank = player.bank.items.find((b) => b.itemId === 'coins');
      const bankHeadroom = existingBank
        ? Math.max(0, MAX_STACK - existingBank.qty)
        : player.bank.items.length < player.bank.maxSlots
          ? MAX_STACK
          : 0;
      coinsToCredit = Math.min(remCoins, bankHeadroom);
    } else {
      coinsToCredit = calcInventoryTakeCap(world, player, 'coins', remCoins, false);
    }
    remCoins -= coinsToCredit;
    if (remCoins > 0) hitSpaceLimit = true;
  }

  if (remItemQty > 0 && remItemId) {
    const def = getItem(remItemId);
    if (def) {
      itemCreditId = def.id;
      if (toBank) {
        const existingBank = player.bank.items.find((b) => b.itemId === def.id);
        const needExtraSlot =
          coinsToCredit > 0 &&
          !player.bank.items.some((b) => b.itemId === 'coins') &&
          def.id !== 'coins'
            ? 1
            : 0;
        const bankHeadroom = existingBank
          ? Math.max(0, MAX_STACK - existingBank.qty)
          : player.bank.items.length + needExtraSlot < player.bank.maxSlots
            ? MAX_STACK
            : 0;
        itemsToCredit = Math.min(remItemQty, bankHeadroom);
      } else {
        itemCreditNote =
          !def.stackable &&
          def.noteable &&
          (asNotes === true || (asNotes !== false && remItemQty > 1));
        const coinTakesNewSlot =
          coinsToCredit > 0 && !getInventoryStackHeadroom(player, 'coins', false).hasStack
            ? 1
            : 0;
        if (def.stackable || itemCreditNote) {
          const info = getInventoryStackHeadroom(player, def.id, itemCreditNote);
          if (info.hasStack) {
            itemsToCredit = Math.min(remItemQty, info.headroom);
          } else if (world.freeInventorySlots(player) - coinTakesNewSlot >= 1) {
            itemsToCredit = Math.min(remItemQty, MAX_STACK);
          }
        } else {
          const availSlots = Math.max(0, world.freeInventorySlots(player) - coinTakesNewSlot);
          itemsToCredit = Math.min(remItemQty, availSlots);
        }
      }
      remItemQty -= itemsToCredit;
      if (remItemQty <= 0) remItemId = null;
      if (remItemQty > 0) hitSpaceLimit = true;
    }
  }

  // Phase 2: Atomic optimistic-locked DB update BEFORE crediting items (prevents any double-collect!)
  const now = Date.now();
  if (coinsToCredit > 0 || itemsToCredit > 0) {
    const upd = sqlite
      .prepare(
        `UPDATE ge_offers
         SET collect_coins = ?, collect_item_qty = ?, collect_item_id = ?, updated_at = ?
         WHERE offer_id = ? AND collect_coins = ? AND collect_item_qty = ?`
      )
      .run(
        remCoins,
        remItemQty,
        remItemId,
        now,
        row.offer_id,
        row.collect_coins,
        row.collect_item_qty
      );
    if (upd.changes !== 1) {
      return { collectedAny: false, hitSpaceLimit: false };
    }

    if (coinsToCredit > 0) {
      if (toBank) {
        depositItemToBank(world, player, 'coins', coinsToCredit);
      } else {
        world.giveItem(player, 'coins', coinsToCredit, { noted: false, dropIfFull: false });
      }
      collectedAny = true;
    }
    if (itemsToCredit > 0 && itemCreditId) {
      if (toBank) {
        depositItemToBank(world, player, itemCreditId, itemsToCredit);
      } else {
        world.giveItem(player, itemCreditId, itemsToCredit, {
          noted: itemCreditNote,
          dropIfFull: false,
        });
      }
      collectedAny = true;
    }
  }

  if (row.status !== 'ACTIVE' && remCoins === 0 && remItemQty === 0) {
    finalizeOrDeleteDbOffer(world, row.offer_id, now);
  }

  return { collectedAny, hitSpaceLimit };
}

/**
 * Handles all C2S Grand Exchange messages. Returns true if consumed.
 */
export function handleGeMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'close_modal') {
    if (player.geOpen) {
      closeGrandExchange(world, player);
      return true;
    }
    return false;
  }

  switch (msg.t) {
    case 'ge_open': {
      openGrandExchange(world, player);
      return true;
    }

    case 'ge_search': {
      if (player.activeTradeId) return true;
      const rawQuery = typeof msg.query === 'string' ? msg.query.slice(0, 40) : '';
      const query = rawQuery.trim().toLowerCase();
      let matched: { itemId: string; name: string; score: number }[];

      if (query.length === 0) {
        matched = TRADEABLE_SEARCH_INDEX.slice(0, 20).map((item, idx) => ({
          itemId: item.itemId,
          name: item.name,
          score: 100 - idx,
        }));
      } else {
        matched = [];
        for (let i = 0; i < TRADEABLE_SEARCH_INDEX.length; i++) {
          const item = TRADEABLE_SEARCH_INDEX[i];
          const score = scoreSearchMatch(query, item.nameLower, item.idLower);
          if (score > 0) {
            matched.push({ itemId: item.itemId, name: item.name, score });
          }
        }
        matched.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
        matched = matched.slice(0, 20);
      }

      const results = matched.map((m) => ({
        itemId: m.itemId,
        name: m.name,
        guidePrice: getCachedGuidePrice(world, m.itemId),
      }));

      world.sendJson(player, { t: 'ge_search_results', results });
      return true;
    }

    case 'ge_place_offer': {
      if (!ensureGeReady(world, player)) return true;

      if (!isValidSlot(msg.slot, GE_SLOTS)) return true;
      const slot = msg.slot;
      if (msg.side !== 'BUY' && msg.side !== 'SELL') return true;

      const def = getItem(msg.itemId);
      if (!def || !def.tradeable || def.id === 'coins') {
        world.addChat(player, 'That item cannot be traded on the Grand Exchange.');
        return true;
      }

      if (!isValidPositiveInt32(msg.qty) || !isValidPositiveInt32(msg.limitPrice)) {
        world.addChat(player, 'Invalid quantity or price.');
        return true;
      }
      const qty = msg.qty;
      const limitPrice = msg.limitPrice;

      const totalCost = safeMulInt32(qty, limitPrice);
      if (totalCost === null || totalCost <= 0) {
        world.addChat(player, 'Total offer value exceeds maximum limit.');
        return true;
      }
      if (msg.side === 'SELL') {
        const guide = Math.max(1, getCachedGuidePrice(world, def.id));
        if (safeMulInt32(qty, Math.max(limitPrice, guide)) === null) {
          world.addChat(player, 'Total offer value exceeds maximum limit.');
          return true;
        }
      }

      const currentSlots = isDbBacked(player)
        ? world.db.loadGeOffersForAccount(player.accountId)
        : ensureSixSlots(player.geOffers);

      if (currentSlots[slot].status !== 'EMPTY') {
        world.addChat(player, 'That Grand Exchange slot is already occupied.');
        return true;
      }

      // Escrow validation & deduction
      if (msg.side === 'BUY') {
        const coinsOwned = world.countItem(player, 'coins');
        if (coinsOwned < totalCost) {
          world.addChat(player, "You don't have enough coins for that offer.");
          return true;
        }
        const removed = world.removeItem(player, 'coins', totalCost);
        if (removed < totalCost) {
          if (removed > 0) world.giveItem(player, 'coins', removed, { dropIfFull: false });
          world.addChat(player, "You don't have enough coins for that offer.");
          return true;
        }
      } else {
        const owned = countInventoryAnyNoted(player, def.id);
        if (owned < qty) {
          world.addChat(player, "You don't have enough of that item to sell.");
          return true;
        }
        const removed = removeInventoryAnyNoted(player, def.id, qty);
        if (removed < qty) {
          if (removed > 0) world.giveItem(player, def.id, removed, { dropIfFull: false });
          world.addChat(player, "You don't have enough of that item to sell.");
          return true;
        }
      }

      world.recalcWeight(player);
      world.sendInventory(player);

      if (!isDbBacked(player)) {
        player.geOffers = currentSlots;
        player.geOffers[slot] = {
          slot,
          side: msg.side,
          status: 'ACTIVE',
          itemId: def.id,
          qtyTotal: qty,
          qtyFilled: 0,
          limitPrice,
          coinsEscrowed: msg.side === 'BUY' ? totalCost : 0,
          collectItemId: def.id,
          collectItemQty: 0,
          collectCoins: 0,
        };
        getEphemeralTickMap(player).set(slot, world.tick);
        getEphemeralGeSet(world).add(player.id);
        sendGeState(world, player);
        return true;
      }

      const now = Date.now();
      const insertRes = world.db.sqlite
        .prepare(
          `INSERT INTO ge_offers (
             account_id, slot, side, item_id, qty_total, qty_filled, limit_price,
             coins_escrowed, collect_item_id, collect_item_qty, collect_coins,
             status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, 0, 0, 'ACTIVE', ?, ?)`
        )
        .run(
          player.accountId,
          slot,
          msg.side,
          def.id,
          qty,
          limitPrice,
          msg.side === 'BUY' ? totalCost : 0,
          def.id,
          now,
          now
        );

      const offerId = Number(insertRes.lastInsertRowid);
      getOfferPlacedMap(world).set(offerId, world.tick);
      worldHasActiveDbOffers.set(world, true);

      // Immediately save player's deducted inventory before matching
      world.savePlayerDirty(player, true);

      // Run continuous FIFO price-time priority matching against resting opposite-side orders
      const notifications = matchDbOffer(world, offerId);
      dispatchNotifications(world, notifications);

      // Always send fresh ge_state to the placing player even if no instant match occurred
      sendGeState(world, player);
      return true;
    }

    case 'ge_abort_offer': {
      if (!ensureGeReady(world, player)) return true;
      if (!isValidSlot(msg.slot, GE_SLOTS)) return true;
      const slot = msg.slot;

      if (!isDbBacked(player)) {
        player.geOffers = ensureSixSlots(player.geOffers);
        const offer = player.geOffers[slot];
        if (!offer || offer.status !== 'ACTIVE') return true;
        if (offer.side === 'BUY') {
          offer.collectCoins = Math.min(MAX_STACK, offer.collectCoins + offer.coinsEscrowed);
          offer.coinsEscrowed = 0;
        } else {
          const rem = Math.max(0, offer.qtyTotal - offer.qtyFilled);
          offer.collectItemId = offer.itemId;
          offer.collectItemQty = Math.min(MAX_STACK, offer.collectItemQty + rem);
        }
        offer.status = 'CANCELLED';
        getEphemeralTickMap(player).delete(slot);
        if (offer.collectCoins === 0 && offer.collectItemQty === 0) {
          player.geOffers[slot] = createEmptySlot(slot);
        }
        sendGeState(world, player);
        world.addChat(player, 'Grand Exchange offer aborted.');
        return true;
      }

      const sqlite = world.db.sqlite;
      const now = Date.now();
      const row = sqlite
        .prepare<GeOfferRow, [number, number]>(
          `SELECT * FROM ge_offers
           WHERE account_id = ? AND slot = ? AND status = 'ACTIVE'
           ORDER BY offer_id DESC
           LIMIT 1`
        )
        .get(player.accountId, slot);

      if (!row) return true;

      let newCollectCoins = row.collect_coins;
      let newCollectItemQty = row.collect_item_qty;
      let newCollectItemId = row.collect_item_id;

      if (row.side === 'BUY') {
        newCollectCoins = Math.min(MAX_STACK, newCollectCoins + row.coins_escrowed);
      } else {
        const rem = Math.max(0, row.qty_total - row.qty_filled);
        newCollectItemQty = Math.min(MAX_STACK, newCollectItemQty + rem);
        if (rem > 0) newCollectItemId = row.item_id;
      }

      sqlite
        .prepare(
          `UPDATE ge_offers
           SET status = 'CANCELLED',
               coins_escrowed = 0,
               collect_coins = ?,
               collect_item_qty = ?,
               collect_item_id = ?,
               updated_at = ?
           WHERE offer_id = ?`
        )
        .run(newCollectCoins, newCollectItemQty, newCollectItemId, now, row.offer_id);

      getOfferPlacedMap(world).delete(row.offer_id);

      if (newCollectCoins === 0 && newCollectItemQty === 0) {
        finalizeOrDeleteDbOffer(world, row.offer_id, now);
      }

      sendGeState(world, player);
      world.addChat(player, 'Grand Exchange offer aborted.');
      return true;
    }

    case 'ge_collect': {
      if (!ensureGeReady(world, player)) return true;
      if (!isValidSlot(msg.slot, GE_SLOTS)) return true;
      const slot = msg.slot;

      const toBank = Boolean(msg.toBank);
      const { collectedAny, hitSpaceLimit } = collectSlotForPlayer(
        world,
        player,
        slot,
        toBank,
        msg.asNotes
      );

      if (collectedAny) {
        world.recalcWeight(player);
        world.sendInventory(player);
        if (toBank && player.bankOpen) {
          world.sendBank(player);
        }
        world.savePlayerDirty(player, true);
      }
      if (hitSpaceLimit) {
        world.addChat(player, toBank ? 'Your bank is full.' : 'Not enough inventory space.');
      }
      sendGeState(world, player);
      return true;
    }

    case 'ge_collect_all': {
      if (!ensureGeReady(world, player)) return true;
      const toBank = Boolean(msg.toBank);
      let anyCollected = false;
      let anySpaceLimit = false;

      for (let slot = 0; slot < GE_SLOTS; slot++) {
        const res = collectSlotForPlayer(world, player, slot, toBank, undefined);
        if (res.collectedAny) anyCollected = true;
        if (res.hitSpaceLimit) anySpaceLimit = true;
      }

      if (anyCollected) {
        world.recalcWeight(player);
        world.sendInventory(player);
        if (toBank && player.bankOpen) {
          world.sendBank(player);
        }
        world.savePlayerDirty(player, true);
      }
      if (anySpaceLimit) {
        world.addChat(player, toBank ? 'Your bank is full.' : 'Not enough inventory space.');
      }
      sendGeState(world, player);
      return true;
    }

    default:
      return false;
  }
}

/**
 * Periodic Grand Exchange engine tick (runs every 5 ticks / 3 seconds).
 * First ensures any crossing player-to-player orders match with true FIFO priority;
 * then provides realistic baseline NPC market liquidity for reasonably priced offers
 * that have rested >= 5 ticks (3s) without a player counterparty.
 */
export function tickGrandExchange(world: WorldHost): void {
  if (world.tick % 5 !== 0) return;

  const sqlite = world.db.sqlite;
  const placedMap = getOfferPlacedMap(world);
  const now = Date.now();
  const notifications: MatchNotification[] = [];

  // Fast-skip DB query when no active DB offers exist (checks once on startup / after new offer)
  if (worldHasActiveDbOffers.get(world) !== false) {
    const offset = worldGeRoundRobinOffset.get(world) ?? 0;
    const activeRows = sqlite
      .prepare<GeOfferRow, [number, number]>(
        `SELECT * FROM ge_offers
         WHERE status = 'ACTIVE' AND qty_filled < qty_total
         ORDER BY created_at ASC, offer_id ASC
         LIMIT ? OFFSET ?`
      )
      .all(MAX_GE_OFFERS_PER_TICK, offset);

    if (activeRows.length === 0) {
      if (offset > 0) {
        worldGeRoundRobinOffset.set(world, 0);
      } else {
        worldHasActiveDbOffers.set(world, false);
      }
    } else {
      worldGeRoundRobinOffset.set(
        world,
        activeRows.length < MAX_GE_OFFERS_PER_TICK ? 0 : offset + activeRows.length
      );

      const stmtSelectLive = sqlite.prepare<GeOfferRow, [number]>(
        `SELECT * FROM ge_offers WHERE offer_id = ?`
      );
      const stmtUpdateOffer = sqlite.prepare(
        `UPDATE ge_offers
         SET qty_filled = ?,
             coins_escrowed = ?,
             collect_item_id = ?,
             collect_item_qty = ?,
             collect_coins = ?,
             status = ?,
             updated_at = ?
         WHERE offer_id = ?`
      );

      // Priority 1: Player-to-player FIFO matches (each runs its own atomic tx)
      const npcCandidates: GeOfferRow[] = [];
      for (const row of activeRows) {
        const live = stmtSelectLive.get(row.offer_id);
        if (!live || live.status !== 'ACTIVE' || live.qty_filled >= live.qty_total) continue;
        const p2pNotes = matchDbOffer(world, live.offer_id);
        if (p2pNotes.length > 0) {
          notifications.push(...p2pNotes);
          continue;
        }
        npcCandidates.push(live);
      }

      // Priority 2: Batch all NPC baseline liquidity updates inside ONE atomic WAL transaction!
      if (npcCandidates.length > 0) {
        const npcLiquidityTx = sqlite.transaction(() => {
          for (const candidate of npcCandidates) {
            const live = stmtSelectLive.get(candidate.offer_id);
            if (!live || live.status !== 'ACTIVE' || live.qty_filled >= live.qty_total) continue;

            const placedTick = placedMap.get(live.offer_id);
            const waitedEnough =
              placedTick !== undefined
                ? world.tick - placedTick >= NPC_LIQUIDITY_WAIT_TICKS
                : now - live.created_at >= NPC_LIQUIDITY_WAIT_MS;
            if (!waitedEnough) continue;

            const guidePrice = Math.max(1, getCachedGuidePrice(world, live.item_id));
            const remaining = live.qty_total - live.qty_filled;
            if (remaining <= 0) continue;

            const fillQty =
              remaining <= 50
                ? remaining
                : Math.min(remaining, Math.max(25, Math.ceil(live.qty_total * 0.35)));

            if (live.side === 'BUY') {
              if (live.limit_price < Math.floor(guidePrice * 0.95)) continue;
              const execPrice = Math.max(1, Math.min(live.limit_price, guidePrice));
              const escrowConsumed = live.limit_price * fillQty;
              const surplusRefund = (live.limit_price - execPrice) * fillQty;
              const nextItems = safeAddInt32(live.collect_item_qty, fillQty);
              const nextCoins = safeAddInt32(live.collect_coins, surplusRefund);
              if (nextItems === null || nextCoins === null) continue;
              const newFilled = live.qty_filled + fillQty;
              const completed = newFilled >= live.qty_total;

              stmtUpdateOffer.run(
                newFilled,
                Math.max(0, live.coins_escrowed - escrowConsumed),
                live.item_id,
                nextItems,
                nextCoins,
                completed ? 'COMPLETED' : 'ACTIVE',
                now,
                live.offer_id
              );

              recordGuidePriceTrade(world, live.item_id, execPrice, fillQty);
              if (completed) placedMap.delete(live.offer_id);

              notifications.push({
                accountId: live.account_id,
                side: 'BUY',
                itemId: live.item_id,
                filledNow: fillQty,
                qtyFilled: newFilled,
                qtyTotal: live.qty_total,
                completed,
              });
            } else {
              if (live.limit_price > Math.ceil(guidePrice * 1.05)) continue;
              const execPrice = Math.max(live.limit_price, guidePrice);
              const proceeds = safeMulInt32(execPrice, fillQty);
              if (proceeds === null) continue;
              const nextCoins = safeAddInt32(live.collect_coins, proceeds);
              if (nextCoins === null) continue;
              const newFilled = live.qty_filled + fillQty;
              const completed = newFilled >= live.qty_total;

              stmtUpdateOffer.run(
                newFilled,
                live.coins_escrowed,
                live.collect_item_id ?? live.item_id,
                live.collect_item_qty,
                nextCoins,
                completed ? 'COMPLETED' : 'ACTIVE',
                now,
                live.offer_id
              );

              recordGuidePriceTrade(world, live.item_id, execPrice, fillQty);
              if (completed) placedMap.delete(live.offer_id);

              notifications.push({
                accountId: live.account_id,
                side: 'SELL',
                itemId: live.item_id,
                filledNow: fillQty,
                qtyFilled: newFilled,
                qtyTotal: live.qty_total,
                completed,
              });
            }
          }
        });
        npcLiquidityTx();
      }
    }
  }

  if (notifications.length > 0) {
    dispatchNotifications(world, notifications);
  }

  // Tick ONLY ephemeral players with active in-memory GE offers (O(E) instead of scanning 10,000 players!)
  const ephSet = ephemeralGePlayers.get(world);
  if (!ephSet || ephSet.size === 0) return;

  for (const pid of ephSet) {
    const player = world.getPlayerById(pid);
    if (!player || isDbBacked(player) || player.geOffers.length === 0) {
      ephSet.delete(pid);
      continue;
    }
    const eTicks = getEphemeralTickMap(player);
    let updated = false;
    let hasRemainingActive = false;

    for (const offer of player.geOffers) {
      if (offer.status !== 'ACTIVE' || offer.qtyFilled >= offer.qtyTotal) continue;
      hasRemainingActive = true;
      const placedTick = eTicks.get(offer.slot) ?? 0;
      if (world.tick - placedTick < NPC_LIQUIDITY_WAIT_TICKS) continue;

      const guidePrice = Math.max(1, getCachedGuidePrice(world, offer.itemId));
      const remaining = offer.qtyTotal - offer.qtyFilled;
      const fillQty =
        remaining <= 50
          ? remaining
          : Math.min(remaining, Math.max(25, Math.ceil(offer.qtyTotal * 0.35)));

      if (offer.side === 'BUY' && offer.limitPrice >= Math.floor(guidePrice * 0.95)) {
        const execPrice = Math.max(1, Math.min(offer.limitPrice, guidePrice));
        const nextItems = safeAddInt32(offer.collectItemQty, fillQty);
        const nextCoins = safeAddInt32(offer.collectCoins, (offer.limitPrice - execPrice) * fillQty);
        if (nextItems === null || nextCoins === null) continue;
        offer.qtyFilled += fillQty;
        offer.coinsEscrowed = Math.max(0, offer.coinsEscrowed - offer.limitPrice * fillQty);
        offer.collectItemId = offer.itemId;
        offer.collectItemQty = nextItems;
        offer.collectCoins = nextCoins;
        if (offer.qtyFilled >= offer.qtyTotal) offer.status = 'COMPLETED';
        recordGuidePriceTrade(world, offer.itemId, execPrice, fillQty);
        updated = true;
      } else if (offer.side === 'SELL' && offer.limitPrice <= Math.ceil(guidePrice * 1.05)) {
        const execPrice = Math.max(offer.limitPrice, guidePrice);
        const proceeds = safeMulInt32(execPrice, fillQty);
        if (proceeds === null) continue;
        const nextCoins = safeAddInt32(offer.collectCoins, proceeds);
        if (nextCoins === null) continue;
        offer.qtyFilled += fillQty;
        offer.collectCoins = nextCoins;
        if (offer.qtyFilled >= offer.qtyTotal) offer.status = 'COMPLETED';
        recordGuidePriceTrade(world, offer.itemId, execPrice, fillQty);
        updated = true;
      }
    }

    if (!hasRemainingActive) {
      ephSet.delete(pid);
    }
    if (updated && player.geOpen) {
      sendGeState(world, player);
    }
  }
}
