// Authoritative 2-Screen Anti-Scam OSRS Player-to-Player Trade Protocol

import {
  INVENTORY_SIZE,
  ItemStack,
  TradeScreenState,
} from '../../shared/types.js';
import { getItem } from '../../shared/items.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { ActiveTrade, ServerPlayer, WorldHost } from '../types.js';
import {
  MAX_INT32,
  isValidNonNegativeInt,
  isValidPositiveInt32,
  isValidSlot,
  safeAddInt32,
} from './security.js';

const MAX_STACK = MAX_INT32;
const TRADE_REQUEST_TTL_TICKS = 100; // 60 seconds
const TRADE_REQUEST_MAX_DIST = 10;
const TRADE_ACTIVE_MAX_DIST = 12;
const ANTI_SCAM_LOCK_TICKS = 5; // 3 seconds (5 * 600ms)

let nextTradeSeq = 1;
const playersWithTradeRequests = new Set<number>();

export function clearPlayerTradeRequests(playerId: number): void {
  playersWithTradeRequests.delete(playerId);
}

function chebyshevDist(a: ServerPlayer, b: ServerPlayer): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

function stackKey(itemId: string, noted?: boolean): string {
  return `${itemId}|${noted ? 1 : 0}`;
}

function countInventoryExact(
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

function countOfferExact(
  offer: readonly ItemStack[],
  itemId: string,
  noted: boolean
): number {
  let total = 0;
  for (let i = 0; i < offer.length; i++) {
    const s = offer[i];
    if (s.itemId === itemId && Boolean(s.noted) === noted && s.qty > 0) {
      total += s.qty;
    }
  }
  return total;
}

function removeInventoryExact(
  inv: (ItemStack | null)[],
  itemId: string,
  noted: boolean,
  qty: number
): number {
  let remaining = Math.floor(qty);
  for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
    const s = inv[i];
    if (!s || s.itemId !== itemId || Boolean(s.noted) !== noted || s.qty <= 0) continue;
    const take = Math.min(remaining, s.qty);
    s.qty -= take;
    remaining -= take;
    if (s.qty <= 0) {
      inv[i] = null;
    }
  }
  return Math.floor(qty) - remaining;
}

function verifyOwnsOffer(
  player: ServerPlayer,
  offer: readonly ItemStack[]
): boolean {
  const needed = new Map<string, { itemId: string; noted: boolean; qty: number }>();
  for (const s of offer) {
    if (!isValidPositiveInt32(s.qty)) return false;
    const def = getItem(s.itemId);
    if (!def || !def.tradeable) return false;
    const noted = Boolean(s.noted);
    const key = stackKey(s.itemId, noted);
    const prev = needed.get(key);
    if (prev) {
      const next = safeAddInt32(prev.qty, s.qty);
      if (next === null) return false;
      prev.qty = next;
    } else {
      needed.set(key, { itemId: s.itemId, noted, qty: s.qty });
    }
  }

  for (const req of needed.values()) {
    if (countInventoryExact(player, req.itemId, req.noted) < req.qty) {
      return false;
    }
  }
  return true;
}

/**
 * Verifies that `player` owns every item in `giving` AND, after removing `giving`,
 * has enough inventory space (via `world.hasSpaceFor`) without stack overflow to hold `receiving`.
 */
function canSwapInventories(
  world: WorldHost,
  player: ServerPlayer,
  giving: readonly ItemStack[],
  receiving: readonly ItemStack[]
): boolean {
  if (!verifyOwnsOffer(player, giving)) return false;

  const simInv: (ItemStack | null)[] = player.inventory.map((s) =>
    s ? { itemId: s.itemId, qty: s.qty, ...(s.noted ? { noted: true } : {}) } : null
  );

  for (const s of giving) {
    const removed = removeInventoryExact(simInv, s.itemId, Boolean(s.noted), s.qty);
    if (removed < s.qty) return false;
  }

  // Guard against 32-bit stack overflow on stackable/noted receives
  const stackTotals = new Map<string, number>();
  for (const s of simInv) {
    if (!s) continue;
    const def = getItem(s.itemId);
    if (def?.stackable || s.noted) {
      const k = stackKey(s.itemId, s.noted);
      const next = safeAddInt32(stackTotals.get(k) ?? 0, s.qty);
      if (next === null) return false;
      stackTotals.set(k, next);
    }
  }
  for (const r of receiving) {
    if (!isValidPositiveInt32(r.qty)) return false;
    const def = getItem(r.itemId);
    if (!def || !def.tradeable) return false;
    if (def.stackable || r.noted) {
      const k = stackKey(r.itemId, r.noted);
      const next = safeAddInt32(stackTotals.get(k) ?? 0, r.qty);
      if (next === null) return false;
      stackTotals.set(k, next);
    }
  }

  const origInv = player.inventory;
  player.inventory = simInv;
  try {
    return world.hasSpaceFor(player, receiving);
  } finally {
    player.inventory = origInv;
  }
}

function calcOfferValueGp(world: WorldHost, offer: readonly ItemStack[]): number {
  let total = 0;
  for (const s of offer) {
    if (s.itemId === 'coins') {
      total += s.qty;
    } else {
      total += s.qty * world.db.getGuidePrice(s.itemId);
    }
  }
  return total;
}

function buildTradeViewFor(
  world: WorldHost,
  trade: ActiveTrade,
  viewerIsA: boolean,
  partner: ServerPlayer
): TradeScreenState {
  const myOffer = viewerIsA ? trade.offerA : trade.offerB;
  const partnerOffer = viewerIsA ? trade.offerB : trade.offerA;
  const myAccepted = viewerIsA ? trade.acceptedA : trade.acceptedB;
  const partnerAccepted = viewerIsA ? trade.acceptedB : trade.acceptedA;
  const lockTicks = Math.max(0, trade.modifiedLockUntilTick - world.tick);
  const partnerModifiedSlots = viewerIsA ? trade.modifiedSlotsB : trade.modifiedSlotsA;

  return {
    tradeId: trade.id,
    partnerId: partner.id,
    partnerName: partner.displayName,
    partnerFreeSlots: world.freeInventorySlots(partner),
    stage: trade.stage,
    myOffer: myOffer.map((s) => ({ ...s })),
    partnerOffer: partnerOffer.map((s) => ({ ...s })),
    myValueGp: calcOfferValueGp(world, myOffer),
    partnerValueGp: calcOfferValueGp(world, partnerOffer),
    myAccepted,
    partnerAccepted,
    modifiedLockTicks: lockTicks,
    modifiedWarning: lockTicks > 0,
    modifiedSlots: lockTicks > 0 ? [...partnerModifiedSlots] : [],
  };
}

function broadcastTradeState(world: WorldHost, trade: ActiveTrade): void {
  const playerA = world.getPlayerById(trade.playerAId);
  const playerB = world.getPlayerById(trade.playerBId);
  if (!playerA || !playerB) return;

  world.sendJson(playerA, {
    t: 'trade_state',
    trade: buildTradeViewFor(world, trade, true, playerB),
  });
  world.sendJson(playerB, {
    t: 'trade_state',
    trade: buildTradeViewFor(world, trade, false, playerA),
  });
}

function closeModalsForTrade(world: WorldHost, player: ServerPlayer): void {
  world.clearPlayerActions(player);
  if (player.bankOpen) {
    player.bankOpen = false;
    world.sendJson(player, { t: 'bank_close' });
  }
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
}

function openTradeSession(
  world: WorldHost,
  playerA: ServerPlayer,
  playerB: ServerPlayer
): void {
  playerA.incomingTradeRequests.delete(playerB.id);
  playerB.incomingTradeRequests.delete(playerA.id);
  if (playerA.incomingTradeRequests.size === 0) {
    playersWithTradeRequests.delete(playerA.id);
  }
  if (playerB.incomingTradeRequests.size === 0) {
    playersWithTradeRequests.delete(playerB.id);
  }

  closeModalsForTrade(world, playerA);
  closeModalsForTrade(world, playerB);

  const tradeId = `trade_${nextTradeSeq++}_${world.tick}`;
  const trade: ActiveTrade = {
    id: tradeId,
    playerAId: playerA.id,
    playerBId: playerB.id,
    stage: 1,
    offerA: [],
    offerB: [],
    acceptedA: false,
    acceptedB: false,
    modifiedLockUntilTick: 0,
    modifiedSlotsA: [],
    modifiedSlotsB: [],
  };

  world.trades.set(tradeId, trade);
  playerA.activeTradeId = tradeId;
  playerB.activeTradeId = tradeId;

  world.faceTile(playerA, playerB.x, playerB.z);
  world.faceTile(playerB, playerA.x, playerA.z);

  broadcastTradeState(world, trade);
}

function applyAntiScamModification(
  world: WorldHost,
  trade: ActiveTrade,
  actorIsA: boolean,
  modifiedIndices: number[]
): void {
  trade.acceptedA = false;
  trade.acceptedB = false;
  trade.modifiedLockUntilTick = world.tick + ANTI_SCAM_LOCK_TICKS;
  const uniqueSlots = Array.from(new Set(modifiedIndices));
  if (actorIsA) {
    trade.modifiedSlotsA = uniqueSlots;
  } else {
    trade.modifiedSlotsB = uniqueSlots;
  }
}

function cloneInventorySnapshot(
  inv: readonly (ItemStack | null)[]
): (ItemStack | null)[] {
  return inv.map((s) =>
    s ? { itemId: s.itemId, qty: s.qty, ...(s.noted ? { noted: true } : {}) } : null
  );
}

function getValidatedTradePair(
  world: WorldHost,
  trade: ActiveTrade,
  actor: ServerPlayer
): { playerA: ServerPlayer; playerB: ServerPlayer } | null {
  const playerA = world.getPlayerById(trade.playerAId);
  const playerB = world.getPlayerById(trade.playerBId);
  if (
    !playerA ||
    !playerB ||
    playerA.activeTradeId !== trade.id ||
    playerB.activeTradeId !== trade.id
  ) {
    cancelPlayerTrade(world, actor, 'Other player is no longer available.');
    return null;
  }
  if (playerA.dead || playerB.dead) {
    cancelPlayerTrade(world, actor, 'Trade cancelled.');
    return null;
  }
  if (
    playerA.inCombatUntilTick > world.tick ||
    playerB.inCombatUntilTick > world.tick
  ) {
    cancelPlayerTrade(world, actor, 'Trade cancelled due to combat.');
    return null;
  }
  if (
    playerA.plane !== playerB.plane ||
    chebyshevDist(playerA, playerB) > TRADE_ACTIVE_MAX_DIST
  ) {
    cancelPlayerTrade(world, actor, 'Trade cancelled — moved too far away.');
    return null;
  }
  return { playerA, playerB };
}

function executeAtomicTradeSwap(
  world: WorldHost,
  trade: ActiveTrade,
  playerA: ServerPlayer,
  playerB: ServerPlayer
): void {
  // Atomic re-entrancy & state verification before mutating anything
  if (
    world.trades.get(trade.id) !== trade ||
    trade.stage !== 2 ||
    !trade.acceptedA ||
    !trade.acceptedB ||
    playerA.activeTradeId !== trade.id ||
    playerB.activeTradeId !== trade.id ||
    playerA.dead ||
    playerB.dead ||
    playerA.plane !== playerB.plane ||
    chebyshevDist(playerA, playerB) > TRADE_ACTIVE_MAX_DIST
  ) {
    cancelPlayerTrade(world, playerA, 'Trade cancelled.');
    return;
  }

  if (
    !canSwapInventories(world, playerA, trade.offerA, trade.offerB) ||
    !canSwapInventories(world, playerB, trade.offerB, trade.offerA)
  ) {
    cancelPlayerTrade(world, playerA, 'Trade failed: insufficient inventory space or missing items.');
    return;
  }

  // Delete trade session & clear locks BEFORE mutating inventories so double-accept / disconnect races are impossible!
  world.trades.delete(trade.id);
  playerA.activeTradeId = null;
  playerB.activeTradeId = null;

  const snapA = cloneInventorySnapshot(playerA.inventory);
  const snapB = cloneInventorySnapshot(playerB.inventory);

  let ok = true;

  // Remove offered items from both inventories
  for (const s of trade.offerA) {
    if (removeInventoryExact(playerA.inventory, s.itemId, Boolean(s.noted), s.qty) !== s.qty) {
      ok = false;
      break;
    }
  }
  if (ok) {
    for (const s of trade.offerB) {
      if (removeInventoryExact(playerB.inventory, s.itemId, Boolean(s.noted), s.qty) !== s.qty) {
        ok = false;
        break;
      }
    }
  }

  // Credit received items to both inventories
  if (ok) {
    for (const s of trade.offerB) {
      const added = world.giveItem(playerA, s.itemId, s.qty, {
        noted: Boolean(s.noted),
        dropIfFull: false,
      });
      if (added !== s.qty) {
        ok = false;
        break;
      }
    }
  }
  if (ok) {
    for (const s of trade.offerA) {
      const added = world.giveItem(playerB, s.itemId, s.qty, {
        noted: Boolean(s.noted),
        dropIfFull: false,
      });
      if (added !== s.qty) {
        ok = false;
        break;
      }
    }
  }

  if (!ok) {
    // Full atomic rollback: zero items created or lost!
    playerA.inventory = snapA;
    playerB.inventory = snapB;
    world.sendInventory(playerA);
    world.sendInventory(playerB);
    world.sendJson(playerA, { t: 'trade_state', trade: null });
    world.sendJson(playerB, { t: 'trade_state', trade: null });
    world.addChat(playerA, 'Trade failed: inventory state changed.');
    world.addChat(playerB, 'Trade failed: inventory state changed.');
    return;
  }

  world.recalcWeight(playerA);
  world.recalcWeight(playerB);
  world.sendInventory(playerA);
  world.sendInventory(playerB);

  world.sendJson(playerA, { t: 'trade_state', trade: null });
  world.sendJson(playerB, { t: 'trade_state', trade: null });

  world.sendSfx(playerA, 'trade_accept');
  world.sendSfx(playerB, 'trade_accept');

  world.addChat(playerA, 'Accepted trade.');
  world.addChat(playerB, 'Accepted trade.');

  world.savePlayerDirty(playerA, true);
  world.savePlayerDirty(playerB, true);
}

/**
 * Initiates a trade request from `player` to `targetPlayerId`, or immediately opens
 * the 2-screen trade interface if `target` already sent a pending request to `player`.
 */
export function requestTrade(
  world: WorldHost,
  player: ServerPlayer,
  targetPlayerId: number
): void {
  if (player.dead) return;
  if (!isValidPositiveInt32(targetPlayerId)) return;
  if (player.tutorialStep < 25) {
    world.addChat(player, 'You must complete Tutorial Island before trading.');
    return;
  }
  if (player.activeTradeId) {
    world.addChat(player, 'You are already in a trade.');
    return;
  }
  if (player.id === targetPlayerId) {
    world.addChat(player, "You can't trade with yourself.");
    return;
  }

  const target = world.getPlayerById(targetPlayerId);
  if (!target) {
    world.addChat(player, 'That player is no longer available.');
    return;
  }
  if (target.dead || target.tutorialStep < 25 || target.activeTradeId) {
    world.addChat(player, 'Other player is busy at the moment.');
    return;
  }
  if (target.plane !== player.plane || chebyshevDist(player, target) > TRADE_REQUEST_MAX_DIST) {
    world.addChat(player, 'You are too far away to trade with that player.');
    return;
  }

  const lowerName = player.username.toLowerCase();
  if (target.ignores.some((ig) => ig.toLowerCase() === lowerName)) {
    world.addChat(player, 'Other player is busy at the moment.');
    return;
  }

  // Mutual request: if target already has a valid pending trade request to player, open immediately!
  const existingExpiry = player.incomingTradeRequests.get(target.id);
  if (existingExpiry !== undefined && existingExpiry >= world.tick) {
    openTradeSession(world, target, player);
    return;
  }

  target.incomingTradeRequests.set(player.id, world.tick + TRADE_REQUEST_TTL_TICKS);
  playersWithTradeRequests.add(target.id);
  world.addChat(player, 'Sending trade offer...');
  world.addChat(
    target,
    `${player.displayName} wishes to trade with you.`,
    'trade',
    player.displayName,
    player.id
  );
}

/**
 * Cancels `player`'s active trade session cleanly with zero item mutations.
 */
export function cancelPlayerTrade(
  world: WorldHost,
  player: ServerPlayer,
  reason?: string
): void {
  const tradeId = player.activeTradeId;
  if (!tradeId) return;

  player.activeTradeId = null;
  world.sendJson(player, { t: 'trade_state', trade: null });

  const trade = world.trades.get(tradeId);
  if (!trade) return;

  world.trades.delete(tradeId);

  const partnerId = trade.playerAId === player.id ? trade.playerBId : trade.playerAId;
  const partner = world.getPlayerById(partnerId);

  if (reason) {
    world.addChat(player, reason);
  }

  if (partner && partner.activeTradeId === tradeId) {
    partner.activeTradeId = null;
    world.sendJson(partner, { t: 'trade_state', trade: null });
    if (!reason || reason === 'Declined trade.') {
      world.addChat(partner, 'Other player declined trade.');
    } else {
      world.addChat(partner, reason);
    }
  }
}

/**
 * Handles all C2S trade messages. Returns true if consumed.
 */
export function handleTradeMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'close_modal') {
    if (player.activeTradeId) {
      cancelPlayerTrade(world, player, 'Declined trade.');
      return true;
    }
    return false;
  }

  switch (msg.t) {
    case 'trade_request': {
      requestTrade(world, player, msg.targetPlayerId);
      return true;
    }

    case 'trade_accept_request': {
      if (player.dead) return true;
      if (!isValidPositiveInt32(msg.fromPlayerId)) return true;
      if (player.tutorialStep < 25) {
        world.addChat(player, 'You must complete Tutorial Island before trading.');
        return true;
      }
      if (player.activeTradeId) {
        world.addChat(player, 'You are already in a trade.');
        return true;
      }

      const expiresAt = player.incomingTradeRequests.get(msg.fromPlayerId);
      if (expiresAt === undefined || expiresAt < world.tick) {
        player.incomingTradeRequests.delete(msg.fromPlayerId);
        world.addChat(player, 'That trade request has expired.');
        return true;
      }

      const requester = world.getPlayerById(msg.fromPlayerId);
      if (!requester || requester.dead || requester.tutorialStep < 25 || requester.activeTradeId) {
        player.incomingTradeRequests.delete(msg.fromPlayerId);
        world.addChat(player, 'Other player is busy at the moment.');
        return true;
      }

      if (
        requester.plane !== player.plane ||
        chebyshevDist(player, requester) > TRADE_REQUEST_MAX_DIST
      ) {
        world.addChat(player, 'You are too far away to trade with that player.');
        return true;
      }

      openTradeSession(world, requester, player);
      return true;
    }

    case 'trade_offer': {
      if (!player.activeTradeId) return true;
      const trade = world.trades.get(player.activeTradeId);
      if (!trade || trade.stage !== 1) return true;
      if (!getValidatedTradePair(world, trade, player)) return true;

      if (!isValidSlot(msg.invSlot, INVENTORY_SIZE)) return true;
      const invSlot = msg.invSlot;

      const stack = player.inventory[invSlot];
      if (!stack || !isValidPositiveInt32(stack.qty)) return true;

      const def = getItem(stack.itemId);
      if (!def) return true;
      if (!def.tradeable) {
        world.addChat(player, "You can't trade this item.");
        return true;
      }

      const isNoted = Boolean(stack.noted);
      const isA = trade.playerAId === player.id;
      const myOffer = isA ? trade.offerA : trade.offerB;

      const ownedTotal = Math.min(
        MAX_STACK,
        countInventoryExact(player, stack.itemId, isNoted)
      );
      const offeredSoFar = countOfferExact(myOffer, stack.itemId, isNoted);
      const availableToOffer = Math.min(MAX_STACK, ownedTotal - offeredSoFar);
      if (availableToOffer <= 0) return true;

      let requested: number;
      if (msg.qty === 'all') {
        requested = availableToOffer;
      } else if (isValidPositiveInt32(msg.qty)) {
        requested = msg.qty;
      } else {
        return true;
      }

      const addQty = Math.min(requested, availableToOffer);
      const touchedSlots: number[] = [];

      if (def.stackable || isNoted) {
        const existingIdx = myOffer.findIndex(
          (entry) => entry.itemId === stack.itemId && Boolean(entry.noted) === isNoted
        );
        if (existingIdx >= 0) {
          const nextQty = safeAddInt32(myOffer[existingIdx].qty, addQty);
          if (nextQty === null) return true;
          myOffer[existingIdx].qty = nextQty;
          touchedSlots.push(existingIdx);
        } else {
          if (myOffer.length >= INVENTORY_SIZE) return true;
          myOffer.push({
            itemId: stack.itemId,
            qty: addQty,
            ...(isNoted ? { noted: true } : {}),
          });
          touchedSlots.push(myOffer.length - 1);
        }
      } else {
        const slotsAvailable = INVENTORY_SIZE - myOffer.length;
        const countToAdd = Math.min(addQty, slotsAvailable);
        if (countToAdd <= 0) return true;
        for (let i = 0; i < countToAdd; i++) {
          myOffer.push({ itemId: stack.itemId, qty: 1 });
          touchedSlots.push(myOffer.length - 1);
        }
      }

      applyAntiScamModification(world, trade, isA, touchedSlots);
      broadcastTradeState(world, trade);
      return true;
    }

    case 'trade_remove': {
      if (!player.activeTradeId) return true;
      const trade = world.trades.get(player.activeTradeId);
      if (!trade || trade.stage !== 1) return true;
      if (!getValidatedTradePair(world, trade, player)) return true;

      const isA = trade.playerAId === player.id;
      const myOffer = isA ? trade.offerA : trade.offerB;
      if (!isValidNonNegativeInt(msg.offerIndex, myOffer.length)) return true;
      const offerIndex = msg.offerIndex;

      const target = myOffer[offerIndex];
      const def = getItem(target.itemId);
      const isNoted = Boolean(target.noted);

      let requested: number;
      if (msg.qty === 'all') {
        requested = MAX_STACK;
      } else if (isValidPositiveInt32(msg.qty)) {
        requested = msg.qty;
      } else {
        return true;
      }

      const touchedSlots: number[] = [offerIndex];

      if (def?.stackable || isNoted) {
        const removeQty = Math.min(requested, target.qty);
        target.qty -= removeQty;
        if (target.qty <= 0) {
          myOffer.splice(offerIndex, 1);
        }
      } else {
        const targetItemId = target.itemId;
        myOffer.splice(offerIndex, 1);
        let remaining = requested - 1;
        for (let i = myOffer.length - 1; i >= 0 && remaining > 0; i--) {
          const entry = myOffer[i];
          if (entry.itemId === targetItemId && !entry.noted) {
            touchedSlots.push(i);
            myOffer.splice(i, 1);
            remaining -= 1;
          }
        }
      }

      applyAntiScamModification(world, trade, isA, touchedSlots);
      broadcastTradeState(world, trade);
      return true;
    }

    case 'trade_accept': {
      if (!player.activeTradeId) return true;
      const trade = world.trades.get(player.activeTradeId);
      if (!trade) return true;

      const pair = getValidatedTradePair(world, trade, player);
      if (!pair) return true;
      const { playerA, playerB } = pair;

      if (world.tick < trade.modifiedLockUntilTick) {
        world.addChat(
          player,
          'Trade was recently modified! Wait a moment before accepting.'
        );
        return true;
      }

      const isA = trade.playerAId === player.id;
      if (isA) {
        trade.acceptedA = true;
      } else {
        trade.acceptedB = true;
      }

      if (trade.stage === 1) {
        if (trade.acceptedA && trade.acceptedB) {
          const aCanHold = canSwapInventories(world, playerA, trade.offerA, trade.offerB);
          const bCanHold = canSwapInventories(world, playerB, trade.offerB, trade.offerA);

          if (!aCanHold || !bCanHold) {
            trade.acceptedA = false;
            trade.acceptedB = false;
            if (!aCanHold) {
              world.addChat(playerA, "You don't have enough inventory space for this trade.");
              world.addChat(playerB, "Other player doesn't have enough inventory space for this trade.");
            }
            if (!bCanHold) {
              world.addChat(playerB, "You don't have enough inventory space for this trade.");
              world.addChat(playerA, "Other player doesn't have enough inventory space for this trade.");
            }
            broadcastTradeState(world, trade);
            return true;
          }

          trade.stage = 2;
          trade.acceptedA = false;
          trade.acceptedB = false;
          trade.modifiedLockUntilTick = 0;
          trade.modifiedSlotsA = [];
          trade.modifiedSlotsB = [];
        }
        broadcastTradeState(world, trade);
        return true;
      }

      // Stage 2: final read-only confirmation
      if (trade.acceptedA && trade.acceptedB) {
        executeAtomicTradeSwap(world, trade, playerA, playerB);
      } else {
        broadcastTradeState(world, trade);
      }
      return true;
    }

    case 'trade_decline': {
      if (player.activeTradeId) {
        cancelPlayerTrade(world, player, 'Declined trade.');
      }
      return true;
    }

    default:
      return false;
  }
}

/**
 * Per-tick trade maintenance: cancels trades on disconnect/death/combat/distance,
 * counts down anti-scam modification locks, and prunes expired trade requests.
 */
export function tickTrades(world: WorldHost): void {
  if (world.trades.size > 0) {
    for (const trade of world.trades.values()) {
      const playerA = world.getPlayerById(trade.playerAId);
      const playerB = world.getPlayerById(trade.playerBId);

      if (
        !playerA ||
        !playerB ||
        playerA.activeTradeId !== trade.id ||
        playerB.activeTradeId !== trade.id
      ) {
        world.trades.delete(trade.id);
        if (playerA && playerA.activeTradeId === trade.id) {
          playerA.activeTradeId = null;
          world.sendJson(playerA, { t: 'trade_state', trade: null });
          world.addChat(playerA, 'Other player disconnected. Trade cancelled.');
        }
        if (playerB && playerB.activeTradeId === trade.id) {
          playerB.activeTradeId = null;
          world.sendJson(playerB, { t: 'trade_state', trade: null });
          world.addChat(playerB, 'Other player disconnected. Trade cancelled.');
        }
        continue;
      }

      if (playerA.dead || playerB.dead) {
        cancelPlayerTrade(world, playerA, 'Trade cancelled.');
        continue;
      }

      if (
        playerA.inCombatUntilTick > world.tick ||
        playerB.inCombatUntilTick > world.tick
      ) {
        cancelPlayerTrade(world, playerA, 'Trade cancelled due to combat.');
        continue;
      }

      if (
        playerA.plane !== playerB.plane ||
        chebyshevDist(playerA, playerB) > TRADE_ACTIVE_MAX_DIST
      ) {
        cancelPlayerTrade(world, playerA, 'Trade cancelled — moved too far away.');
        continue;
      }

      if (trade.modifiedLockUntilTick > 0) {
        if (world.tick >= trade.modifiedLockUntilTick) {
          trade.modifiedLockUntilTick = 0;
          trade.modifiedSlotsA = [];
          trade.modifiedSlotsB = [];
        }
        broadcastTradeState(world, trade);
      }
    }
  }

  // Periodically prune expired incoming trade requests (O(R) active recipients only — never O(10,000)!)
  if (world.tick % 20 === 0 && playersWithTradeRequests.size > 0) {
    for (const pid of playersWithTradeRequests) {
      const player = world.getPlayerById(pid);
      if (!player || player.incomingTradeRequests.size === 0) {
        playersWithTradeRequests.delete(pid);
        continue;
      }
      for (const [fromId, expiresAt] of player.incomingTradeRequests.entries()) {
        if (expiresAt < world.tick) {
          player.incomingTradeRequests.delete(fromId);
        }
      }
      if (player.incomingTradeRequests.size === 0) {
        playersWithTradeRequests.delete(pid);
      }
    }
  }
}
