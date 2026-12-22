// Unified OSRS Gameplay Systems Barrel for Open OldRune
// Exports createGameplaySystems(): GameplaySystems consumed by server/GameWorld.ts.

import { ITEMS_BY_ID } from '../../shared/items.js';
import {
  INVENTORY_SIZE,
  WILDERNESS_DITCH_Z,
  getWildernessLevel,
  type WorldObjectDef,
} from '../../shared/types.js';
import { isWalkableTile } from '../../shared/worldMap.js';
import { ALTAR_PORTALS } from '../../shared/regions/dungeons.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type {
  GameplaySystems,
  PendingInteraction,
  ServerNpc,
  ServerPlayer,
  TutorialEvent,
  WorldHost,
} from '../types.js';

import {
  handlePrayerMessage,
  tickPrayersAndRegen as tickPrayersAndRegenImpl,
} from './prayer.js';
import { handleMagicMessage, tickHomeTeleport } from './magic.js';
import {
  clearPlayerCombatState,
  drinkPotion,
  eatFood,
  equipItem,
  handleCombatMessage,
  startPlayerDeath,
  tickPlayerCombat,
} from './combat.js';
import {
  handleDeathMessage,
  isDeathsDomainPortalObject,
  loadPlayerDeathState,
  openDeathOfficeModal,
  savePlayerDeathState,
  tickPlayerGravestone,
} from './death.js';
import {
  clearPlayerNpcState,
  handleDialogueMessage,
  handleNpcKilled,
  handleShipCharterFare,
  openNpcDialogue,
  openStrongholdQuizDoor,
  returnFromRuneEssenceMine,
  teleportToRuneEssenceMine,
  tickNpcs as tickNpcsImpl,
} from './npcAI.js';
import {
  closeBank,
  handleBankMessage,
  openBank,
} from './banking.js';
import {
  cancelPlayerTrade,
  clearPlayerTradeRequests,
  handleTradeMessage,
  requestTrade,
  tickTrades,
} from './trading.js';
import {
  closeGrandExchange,
  handleGeMessage,
  initGrandExchange,
  openGrandExchange,
  registerOnlineAccount,
  tickGrandExchange,
  unregisterOnlineAccount,
} from './grandExchange.js';
import {
  closeShop,
  handleShopMessage,
  initShops,
  openShop,
  resolveShopIdForNpc,
  tickShops,
} from './shops.js';
import {
  clearPlayerExpansionState,
  handleExpansionInvUse,
  handleExpansionMessage,
} from './quests_f2p_expansion.js';
import {
  handleBonusObjectInteract,
  tickBonusPoison,
} from './bonus_expansion.js';
import {
  assignVannakaSlayerTask,
  clearPlayerWave6Runtime,
  handleEnchantedGemCheck,
  tickWave6Bosses,
} from './wave6_endgame.js';
import {
  canPassTutorialGate as canPassTutorialGateImpl,
  canUseTutorialTransition,
  getPlayerHintArrow,
  handleTutorialMessage,
  onTutorialEvent as onTutorialEventImpl,
} from './tutorial.js';
import {
  handleQuestItemOnItem,
  handleQuestItemOnObject,
  handleQuestObjectInteract,
  tickQuestProximityTriggers,
} from './quests.js';
import {
  handleDigSpade,
  handleOpenRewardCasket,
  handleReadClueScroll,
} from './clues.js';
import {
  handleBuryBones,
  handleSearchBirdsNest,
  handleSkillingItemOnItem,
  handleSkillingItemOnNpc,
  handleSkillingItemOnObject,
  handleSkillingMessage,
  handleSkillingNpcInteract,
  handleSkillingObjectInteract,
  openTanningInterface,
  tickSkilling,
} from './skilling.js';
import {
  DEFAULT_INTERACT_REACH,
  isNearNpc,
  isNearObject,
  isValidPositiveInt32,
  isValidSlot,
} from './security.js';

// Messages strictly BLOCKED while a player-to-player trade is active (zero mid-trade item-move/dupe window!)
const TRADE_BLOCKED_MSG_TYPES = new Set<string>([
  'inv_swap',
  'equip_remove',
  'item_on_item',
  'cast_spell_item',
  'cast_spell_player',
  'cast_spell_ground',
  'cast_teleport',
  'bank_deposit',
  'bank_withdraw',
  'bank_deposit_inventory',
  'bank_deposit_equipment',
  'bank_move',
  'bank_settings',
  'bank_toggle_placeholders',
  'unnote_banker',
  'shop_buy',
  'shop_sell',
  'shop_value',
  'ge_open',
  'ge_place_offer',
  'ge_abort_offer',
  'ge_collect',
  'ge_collect_all',
  'ge_search',
  'makex_confirm',
  'smith_anvil',
  'tan_hide',
  'craft_jewellery',
  'canoe_travel',
  'makeover_salon',
  'dialogue_continue',
  'dialogue_option',
  'dialogue_input',
  'climb_choice',
  'skip_tutorial',
  'tutorial_veteran_skip',
  'gravestone_interact',
  'gravestone_take',
  'gravestone_take_all',
  'death_office_open_req',
  'death_office_take',
  'death_office_take_all',
  'death_office_summon_gravestone',
  'death_coffer_deposit',
]);

/**
 * Shared authentic OSRS Bank Un-Noting helper (Banker NPC, Bank Booth, Bank Chest, & unnote_banker C2S).
 * Fixes off-by-1 bug: if un-noting the ENTIRE stack, the note's own slot is freed too (free + 1)!
 */
function tryUnnoteItemAtBank(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  sourceLabel: string
): boolean {
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || !stack.noted || !isValidPositiveInt32(stack.qty)) return false;

  const free = world.freeInventorySlots(player);
  const canUnnote = stack.qty <= free + 1 ? stack.qty : free;
  if (canUnnote <= 0) {
    world.addChat(player, 'You have no free inventory space to un-note that.');
    return true;
  }

  const removed = world.removeItem(player, stack.itemId, canUnnote, {
    slot,
    noted: true,
  });
  if (removed > 0) {
    world.giveItem(player, stack.itemId, removed, { noted: false });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.addChat(
      player,
      `${sourceLabel} exchanges ${removed} bank note${removed === 1 ? '' : 's'} for items.`
    );
    player.dirty = true;
  }
  return true;
}

function closeAllGameplayModals(world: WorldHost, player: ServerPlayer): void {
  if (player.bankOpen) closeBank(world, player);
  if (player.openShopId) closeShop(world, player);
  if (player.geOpen) closeGrandExchange(world, player);
  if (player.activeTradeId) cancelPlayerTrade(world, player);
  if (player.pendingMakeX) {
    player.pendingMakeX = null;
    world.sendJson(player, { t: 'makex_prompt', prompt: null });
  }
}

function handleInventoryUse(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  action: 'Eat' | 'Drink' | 'Bury' | 'Wear' | 'Wield' | 'Search' | 'Drop' | 'Examine'
): void {
  if (!isValidSlot(slot, INVENTORY_SIZE)) return;
  const stack = player.inventory[slot];
  if (!stack || !isValidPositiveInt32(stack.qty)) return;
  const def = ITEMS_BY_ID[stack.itemId];
  if (!def) return;

  if (action === 'Examine') {
    world.addChat(player, stack.noted ? `Swap this note at any bank for a ${def.name}.` : def.examine);
    return;
  }

  if (player.dead) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot do that while in a trade.');
    return;
  }

  if (action === 'Drop') {
    const qty = stack.qty;
    const noted = Boolean(stack.noted);
    const inWildy = getWildernessLevel(player.x, player.z, player.plane) > 0;
    const isConsumable =
      def.healAmount !== undefined || def.potionEffect !== undefined;
    // Authentic OSRS Wilderness Drop Rule:
    // Tradeable non-food/non-potion drops appear IMMEDIATELY to other players; food/potions stay private!
    const publicTicks = inWildy
      ? isConsumable || !def.tradeable
        ? 99999
        : 0
      : 100;
    player.inventory[slot] = null;
    world.addGroundItem(stack.itemId, qty, player.plane, player.x, player.z, {
      ownerPlayerId: player.id,
      noted,
      publicTicks,
      despawnTicks: 200,
    });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.sendSfx(player, 'drop');
    player.dirty = true;
    return;
  }

  if (action === 'Eat') {
    if (!eatFood(world, player, slot)) {
      world.addChat(player, 'You cannot eat that.');
    }
    return;
  }

  if (action === 'Drink') {
    if (!drinkPotion(world, player, slot)) {
      // Allow Beer / Cup of Tea / Jug of Wine to be consumed with Drink too
      if (!eatFood(world, player, slot)) {
        world.addChat(player, 'You cannot drink that.');
      }
    }
    return;
  }

  if (action === 'Wear' || action === 'Wield') {
    equipItem(world, player, slot);
    return;
  }

  if (action === 'Bury') {
    if (!handleBuryBones(world, player, slot)) {
      world.addChat(player, 'You cannot bury that.');
    }
    return;
  }

  // F2P Expansion item actions (Antique Lamp, Diango's Chronicle, Skull Sceptre, X Marks the Spot, Pirate Message)
  if (handleExpansionInvUse(world, player, slot, action)) {
    return;
  }

  // Wave 6 Enchanted Gem Slayer Task Check!
  if (stack.itemId === 'enchanted_gem' && (action === 'Search' || action === 'Check' || action === 'Rub')) {
    handleEnchantedGemCheck(world, player);
    return;
  }

  if (action === 'Search') {
    if (
      !handleReadClueScroll(world, player, slot) &&
      !handleDigSpade(world, player, slot) &&
      !handleOpenRewardCasket(world, player, slot) &&
      !handleSearchBirdsNest(world, player, slot)
    ) {
      world.addChat(player, 'Nothing interesting happens.');
    }
  }
}

export function createGameplaySystems(): GameplaySystems {
  return {
    init(world: WorldHost): void {
      initShops(world);
      initGrandExchange(world);
    },

    onPlayerJoin(world: WorldHost, player: ServerPlayer): void {
      const phase50 = (player.id % 50) + 1;
      const phase100 = (player.id % 100) + 1;
      if (player.specRegenTick <= 0) player.specRegenTick = world.tick + phase50;
      if (player.hpRegenTick <= 0) player.hpRegenTick = world.tick + phase100;
      if (player.statRestoreTick <= 0) player.statRestoreTick = world.tick + phase50;
      registerOnlineAccount(world, player);
      loadPlayerDeathState(world, player);
      world.sendTutorialState(player);
    },

    onPlayerLeave(world: WorldHost, player: ServerPlayer): void {
      savePlayerDeathState(world, player);
      unregisterOnlineAccount(world, player);
      clearPlayerCombatState(player.id);
      clearPlayerWave6Runtime(player.id);
      clearPlayerNpcState(player.id);
      clearPlayerExpansionState(player.id);
      clearPlayerTradeRequests(player.id);
      if (player.activeTradeId) {
        cancelPlayerTrade(world, player, 'Other player disconnected.');
      }
      if (player.bankOpen) closeBank(world, player);
      if (player.openShopId) closeShop(world, player);
      if (player.geOpen) closeGrandExchange(world, player);
    },

    handleMessage(world: WorldHost, player: ServerPlayer, msg: C2SMessage): boolean {
      // Modal close cleans up gameplay modals then falls through to GameWorld
      if (msg.t === 'close_modal') {
        closeAllGameplayModals(world, player);
        if (player.activeDialogue) {
          world.sendDialogue(player, null);
        }
        return false;
      }

      // HARD ANTI-DUPE LOCK: Block all inventory/bank/shop/GE/equip/alch/skilling mutations while in an active Trade!
      if (player.activeTradeId) {
        if (
          TRADE_BLOCKED_MSG_TYPES.has(msg.t) ||
          (msg.t === 'inv_use' && msg.action !== 'Examine')
        ) {
          world.addChat(player, 'You cannot do that while in a trade.');
          return true;
        }
      }

      // World movement/non-Examine actions dismiss open Bank/Shop/GE/Trade/Dialogue windows cleanly
      const isNonExamineWorldAction =
        msg.t === 'walk' ||
        (msg.t === 'interact_object' && msg.action !== 'Examine') ||
        (msg.t === 'interact_wall' && msg.action !== 'Examine') ||
        (msg.t === 'interact_npc' && msg.action !== 'Examine') ||
        (msg.t === 'interact_ground' && msg.action !== 'Examine') ||
        (msg.t === 'interact_player' && msg.action !== 'Examine') ||
        msg.t === 'item_on_object' ||
        msg.t === 'item_on_npc' ||
        msg.t === 'cast_spell_npc';
      if (isNonExamineWorldAction) {
        closeAllGameplayModals(world, player);
        if (player.activeDialogue) {
          world.sendDialogue(player, null);
        }
      }

      // Tutorial hooks for run toggle & emotes (let GameWorld perform the action!)
      if (msg.t === 'toggle_run') {
        onTutorialEventImpl(world, player, { kind: 'run_toggled' });
        return false;
      }
      if (msg.t === 'emote') {
        onTutorialEventImpl(world, player, { kind: 'emote_performed' });
        return false;
      }

      // Instant Examine on NPCs and World Objects (no walking required)
      if (msg.t === 'interact_npc' && msg.action === 'Examine') {
        const npc = world.getNpcById(msg.npcId);
        if (npc) world.addChat(player, npc.archetype.examine);
        return true;
      }
      if (msg.t === 'interact_object' && msg.action === 'Examine') {
        const obj = world.map.objectsById.get(msg.objectId);
        if (obj) {
          world.addChat(player, obj.examine);
        } else if (msg.objectId >= 50000 && world.fires.has(msg.objectId)) {
          world.addChat(player, 'A crackling campfire. Warm enough to cook food.');
        }
        return true;
      }

      // Guard Tutorial Island transition objects (e.g., Step 20 Cavern Exit Ladder requires ranged rat kill)
      if (msg.t === 'interact_object') {
        const obj = world.map.objectsById.get(msg.objectId);
        if (obj && obj.tutorialTag && obj.transition && !canUseTutorialTransition(world, player, obj)) {
          return true;
        }
      }

      // Player-to-player Trade shortcut via right-click menu
      if (msg.t === 'interact_player' && msg.action === 'Trade') {
        requestTrade(world, player, msg.playerId);
        return true;
      }

      // Specialized gameplay subsystems
      if (handleTutorialMessage(world, player, msg)) return true;
      if (handleDeathMessage(world, player, msg)) return true;
      if (handleExpansionMessage(world, player, msg)) return true;
      if (handleDialogueMessage(world, player, msg)) return true;
      if (handlePrayerMessage(world, player, msg)) return true;
      if (handleMagicMessage(world, player, msg)) return true;
      if (handleCombatMessage(world, player, msg)) return true;
      if (handleBankMessage(world, player, msg)) return true;
      if (handleShopMessage(world, player, msg)) return true;
      if (handleTradeMessage(world, player, msg)) return true;
      if (handleGeMessage(world, player, msg)) return true;
      if (handleSkillingMessage(world, player, msg)) return true;

      if (msg.t === 'inv_use') {
        handleInventoryUse(world, player, msg.slot, msg.action);
        return true;
      }

      if (msg.t === 'unnote_banker') {
        if (!isValidSlot(msg.invSlot, INVENTORY_SIZE)) return true;
        let nearBank = false;
        let label = 'The bank';
        if (msg.npcId !== undefined) {
          const npc = world.getNpcById(msg.npcId);
          if (npc && npc.archetype.isBanker && isNearNpc(player, npc, DEFAULT_INTERACT_REACH)) {
            nearBank = true;
            label = 'The banker';
          }
        }
        if (!nearBank && msg.objectId !== undefined) {
          const obj = world.map.objectsById.get(msg.objectId);
          if (
            obj &&
            (obj.category === 'bank_booth' || obj.category === 'bank_chest') &&
            isNearObject(player, obj, DEFAULT_INTERACT_REACH)
          ) {
            nearBank = true;
            label = 'The bank booth';
          }
        }
        if (!nearBank) {
          world.addChat(player, 'You must be next to a banker or bank booth to un-note items.');
          return true;
        }
        if (!tryUnnoteItemAtBank(world, player, msg.invSlot, label)) {
          world.addChat(player, 'Nothing interesting happens.');
        }
        return true;
      }

      if (msg.t === 'item_on_item') {
        if (
          !isValidSlot(msg.fromSlot, INVENTORY_SIZE) ||
          !isValidSlot(msg.toSlot, INVENTORY_SIZE) ||
          msg.fromSlot === msg.toSlot
        ) {
          return true;
        }
        if (handleQuestItemOnItem(world, player, msg.fromSlot, msg.toSlot)) {
          return true;
        }
        if (handleSkillingItemOnItem(world, player, msg.fromSlot, msg.toSlot)) {
          return true;
        }
        world.addChat(player, 'Nothing interesting happens.');
        return true;
      }

      return false;
    },

    handleInteractionArrived(
      world: WorldHost,
      player: ServerPlayer,
      interaction: PendingInteraction
    ): void {
      if (player.dead) return;

      if (interaction.kind === 'object') {
        let obj = world.map.objectsById.get(interaction.objectId);
        if (!obj && interaction.objectId >= 50000) {
          const fire = world.fires.get(interaction.objectId);
          if (fire) {
            obj = {
              id: fire.id,
              modelId: 'campfire',
              category: 'campfire',
              name: 'Fire',
              examine: 'A warm crackling campfire.',
              plane: fire.plane,
              x: fire.x,
              z: fire.z,
              width: 1,
              depth: 1,
              rotation: 0,
              buildingId: 0,
              solid: false,
              blocksProjectiles: false,
              actions: ['Cook', 'Examine'],
            };
          }
        }
        if (!obj) return;
        const maxReach = obj.category === 'ship_charter' ? 9 : DEFAULT_INTERACT_REACH;
        if (!isNearObject(player, obj, maxReach)) return;

        world.faceTile(player, obj.x, obj.z);

        if (obj.category === 'bank_booth' || obj.category === 'bank_chest') {
          openBank(world, player);
          return;
        }
        if (obj.category === 'ge_booth' || obj.category === 'ge_pillar') {
          openGrandExchange(world, player);
          return;
        }
        if (isDeathsDomainPortalObject(obj)) {
          openDeathOfficeModal(world, player);
          return;
        }
        if (
          obj.questTag === 'zanaris_shed_door' ||
          obj.questTag === 'zanaris_exit_portal' ||
          obj.questTag === 'kbd_lever_in' ||
          obj.questTag === 'kbd_lever_out'
        ) {
          if (handleBonusObjectInteract(world, player, obj, interaction.action)) {
            return;
          }
        }
        if (
          obj.transition?.portalDest &&
          (obj.questTag === 'tzhaar_fight_cave_entrance' ||
            obj.questTag === 'tzhaar_fight_cave_exit' ||
            obj.questTag === 'slayer_tower_exit')
        ) {
          const dest = obj.transition.portalDest;
          world.playPlayerAnim(player, 'open_interact', 2);
          world.sendSfx(player, 'door_open', dest.x, dest.z);
          world.teleportPlayer(player, dest.plane, dest.x, dest.z);
          world.addChat(player, `You pass through the ${obj.name}.`, 'milestone');
          return;
        }
        if (obj.category === 'portal' && obj.transition?.portalDest) {
          // Return portal from Rune Essence Mine
          if (
            obj.name.toLowerCase().includes('essence') &&
            returnFromRuneEssenceMine(world, player)
          ) {
            return;
          }
          // Authentic OSRS Mysterious Ruins: STRICTLY require matching Talisman OR equipped Tiara (NO quest bypass!)
          if (obj.transition.reqItemId) {
            const reqTalisman = obj.transition.reqItemId;
            const reqTiara = reqTalisman.endsWith('_talisman')
              ? reqTalisman.replace('_talisman', '_tiara')
              : null;
            const hasTalisman =
              world.countItem(player, reqTalisman, { includeNoted: false }) > 0;
            const hasTiaraEquipped =
              Boolean(reqTiara) && player.equipment.head?.itemId === reqTiara;
            if (!hasTalisman && !hasTiaraEquipped) {
              const itemName =
                ITEMS_BY_ID[reqTalisman]?.name ?? reqTalisman;
              world.addChat(
                player,
                `You need a ${itemName}${reqTiara ? ` (or equipped ${reqTiara.replace(/_/g, ' ')})` : ''} to enter these mysterious ruins.`
              );
              return;
            }
          }
          const dest = obj.transition.portalDest;
          world.playPlayerAnim(player, 'teleport_cast', 3);
          world.sendSfx(player, 'teleport');
          world.teleportPlayer(player, dest.plane, dest.x, dest.z);
          world.addChat(player, 'You step through the mystical portal.');
          return;
        }
        // Surface Runecrafting Mysterious Ruins (e.g. Falador Air & Mind Altar Ruins) -> Altar Temple portal
        if (
          obj.category === 'runecraft_altar' &&
          obj.name.toLowerCase().includes('ruins') &&
          obj.resourceType &&
          obj.resourceType in ALTAR_PORTALS
        ) {
          const elem = obj.resourceType as keyof typeof ALTAR_PORTALS;
          const reqTalisman = `${elem}_talisman`;
          const reqTiara = `${elem}_tiara`;
          const hasTalisman =
            world.countItem(player, reqTalisman, { includeNoted: false }) > 0;
          const hasTiaraEquipped = player.equipment.head?.itemId === reqTiara;
          if (!hasTalisman && !hasTiaraEquipped) {
            const itemName = ITEMS_BY_ID[reqTalisman]?.name ?? reqTalisman;
            world.addChat(
              player,
              `You need a ${itemName} (or equipped ${reqTiara.replace(/_/g, ' ')}) to enter these mysterious ruins.`
            );
            return;
          }
          const dest = ALTAR_PORTALS[elem].entry;
          world.playPlayerAnim(player, 'teleport_cast', 3);
          world.sendSfx(player, 'teleport');
          world.teleportPlayer(player, dest.plane, dest.x, dest.z);
          world.addChat(player, `You step through the ${elem} ruins into the sacred altar temple.`);
          return;
        }
        // Stiles (Climb-over)
        if (
          obj.category === 'stile' ||
          obj.name.toLowerCase().includes('stile')
        ) {
          const dx = Math.sign(obj.x - player.x);
          const dz = Math.sign(obj.z - player.z);
          const landX = obj.x + (dx !== 0 ? dx : 0);
          const landZ = obj.z + (dz !== 0 ? dz : (dx === 0 ? 1 : 0));
          if (isWalkableTile(world.map, player.plane, landX, landZ)) {
            world.playPlayerAnim(player, 'emote_jump', 2);
            world.teleportPlayer(player, player.plane, landX, landZ);
            world.addChat(player, 'You climb over the stile.');
          } else {
            world.addChat(player, 'You cannot climb over from this side.');
          }
          return;
        }
        // Stronghold of Security Quiz Doors
        if (
          obj.name.toLowerCase().includes('stronghold') &&
          obj.name.toLowerCase().includes('gate')
        ) {
          const dx = Math.sign(obj.x - player.x);
          const dz = Math.sign(obj.z - player.z);
          const destX = obj.x + dx;
          const destZ = obj.z + dz;
          openStrongholdQuizDoor(world, player, obj.id, 1, destX, destZ, player.plane);
          return;
        }
        if (obj.category === 'ship_charter' && obj.transition?.portalDest) {
          const fare = obj.transition.tollCostGp ?? 0;
          if (fare > 0) {
            if (world.countItem(player, 'coins') < fare) {
              world.addChat(
                player,
                `You need ${fare} coins to charter passage on this ship.`
              );
              return;
            }
            const removed = world.removeItem(player, 'coins', fare);
            if (removed < fare) {
              if (removed > 0) world.giveItem(player, 'coins', removed, { dropIfFull: false });
              world.addChat(
                player,
                `You need ${fare} coins to charter passage on this ship.`
              );
              return;
            }
            world.sendInventory(player);
          }
          const dest = obj.transition.portalDest;
          world.sendSfx(player, 'teleport');
          world.teleportPlayer(player, dest.plane, dest.x, dest.z);
          world.addChat(player, 'You board the ship and sail across the sea...');
          world.savePlayerDirty(player);
          return;
        }
        if (
          obj.category === 'ship_charter' &&
          obj.name.toLowerCase().includes('entrana')
        ) {
          const hasCombatGear =
            Object.values(player.equipment).some((s) => Boolean(s)) ||
            player.inventory.some((s) => {
              if (!s) return false;
              const def = ITEMS_BY_ID[s.itemId];
              return Boolean(def?.equipSlot);
            });
          world.addChat(
            player,
            hasCombatGear
              ? "The monks stop you at the gangplank: 'No weapons or armour are permitted aboard the ship to sacred Entrana!'"
              : "The monks bow peacefully: 'The pilgrim ship to Entrana is provisioning for its next voyage. May Saradomin guide your path.'"
          );
          return;
        }
        if (obj.category === 'wilderness_ditch') {
          const headingNorth = player.z >= WILDERNESS_DITCH_Z;
          const destZ = headingNorth
            ? WILDERNESS_DITCH_Z - 2
            : WILDERNESS_DITCH_Z + 2;
          world.playPlayerAnim(player, 'emote_jump', 2);
          world.teleportPlayer(player, 0, obj.x, destZ);
          world.addChat(
            player,
            headingNorth
              ? 'You leap across the Wilderness ditch. Beware — other players can attack you here!'
              : 'You leap south across the Wilderness ditch into safety.',
            headingNorth ? 'alert' : 'game'
          );
          return;
        }
        if (handleQuestObjectInteract(world, player, obj, interaction.action)) {
          return;
        }
        if (handleSkillingObjectInteract(world, player, obj, interaction.action)) {
          return;
        }
        world.addChat(player, obj.examine);
        return;
      }

      if (interaction.kind === 'item_on_object') {
        let obj: WorldObjectDef | undefined = world.map.objectsById.get(
          interaction.objectId
        );

        // Support dynamic player-lit campfires (objectId >= 50000)
        if (!obj && interaction.objectId >= 50000) {
          const fire = world.fires.get(interaction.objectId);
          if (fire) {
            obj = {
              id: fire.id,
              modelId: 'campfire',
              category: 'campfire',
              name: 'Fire',
              examine: 'A warm crackling campfire.',
              plane: fire.plane,
              x: fire.x,
              z: fire.z,
              width: 1,
              depth: 1,
              rotation: 0,
              buildingId: 0,
              solid: false,
              blocksProjectiles: false,
              actions: ['Cook', 'Examine'],
            };
          }
        }

        if (!obj) {
          world.addChat(player, 'That fire has burned out.');
          return;
        }
        if (!isValidSlot(interaction.slot, INVENTORY_SIZE)) return;
        if (!isNearObject(player, obj, DEFAULT_INTERACT_REACH)) return;

        world.faceTile(player, obj.x, obj.z);

        // Authentic OSRS: Use matching Talisman on Mysterious Ruins to enter Runecrafting Altar
        if (
          (obj.category === 'portal' && obj.transition?.portalDest) ||
          (obj.category === 'runecraft_altar' &&
            obj.name.toLowerCase().includes('ruins') &&
            obj.resourceType &&
            obj.resourceType in ALTAR_PORTALS)
        ) {
          const stack = player.inventory[interaction.slot];
          const elem =
            obj.resourceType && obj.resourceType in ALTAR_PORTALS
              ? (obj.resourceType as keyof typeof ALTAR_PORTALS)
              : null;
          const reqItem =
            obj.transition?.reqItemId ?? (elem ? `${elem}_talisman` : undefined);
          const portalDest =
            obj.transition?.portalDest ?? (elem ? ALTAR_PORTALS[elem].entry : undefined);
          if (stack && !stack.noted && portalDest) {
            const matchesTalisman = reqItem
              ? stack.itemId === reqItem
              : obj.name.toLowerCase().includes('ruins') &&
                stack.itemId.endsWith('_talisman');
            if (matchesTalisman) {
              const talismanName =
                ITEMS_BY_ID[stack.itemId]?.name ?? 'talisman';
              world.playPlayerAnim(player, 'teleport_cast', 3);
              world.sendSfx(player, 'teleport');
              world.teleportPlayer(player, portalDest.plane, portalDest.x, portalDest.z);
              world.addChat(
                player,
                `You hold the ${talismanName} towards the mysterious ruins and feel a powerful force pull you through...`
              );
              return;
            }
            if (reqItem && stack.itemId.endsWith('_talisman')) {
              world.addChat(
                player,
                'That talisman does not resonate with these mysterious ruins.'
              );
              return;
            }
          }
        }

        // Authentic OSRS: Un-note bank notes directly on Bank Booths & Bank Chests!
        if (obj.category === 'bank_booth' || obj.category === 'bank_chest') {
          if (tryUnnoteItemAtBank(world, player, interaction.slot, 'The bank')) {
            return;
          }
        }

        if (handleQuestItemOnObject(world, player, interaction.slot, obj)) {
          return;
        }
        if (handleSkillingItemOnObject(world, player, interaction.slot, obj)) {
          return;
        }
        world.addChat(player, 'Nothing interesting happens.');
        return;
      }

      if (interaction.kind === 'npc') {
        const npc = world.getNpcById(interaction.npcId);
        if (!npc || !isNearNpc(player, npc, DEFAULT_INTERACT_REACH)) return;

        world.faceTile(player, npc.x, npc.z);
        const action = interaction.action;

        if (action === 'Bank' && npc.archetype.isBanker) {
          openBank(world, player);
          return;
        }
        if (action === 'Reclaim' && npc.typeId === 'death_reaper') {
          openDeathOfficeModal(world, player);
          return;
        }
        if (action === 'Exchange' && npc.archetype.isGeClerk) {
          openGrandExchange(world, player);
          return;
        }
        if (action === 'Pay-fare' && npc.archetype.isShipCharter) {
          handleShipCharterFare(world, player, npc);
          return;
        }
        if (
          action === 'Teleport' &&
          (npc.typeId === 'shop_aubury' || npc.typeId === 'archmage_sedridor')
        ) {
          teleportToRuneEssenceMine(world, player, npc);
          return;
        }
        if (action === 'Assignment' && npc.typeId === 'vannaka') {
          assignVannakaSlayerTask(world, player, false);
          return;
        }
        if (action === 'Trade') {
          if (npc.archetype.isTanner) {
            openTanningInterface(world, player);
            return;
          }
          const resolvedShopId = resolveShopIdForNpc(
            npc.typeId,
            npc.archetype.shopId
          );
          if (resolvedShopId) {
            openShop(world, player, resolvedShopId);
            return;
          }
        }
        if (
          action === 'Pickpocket' ||
          action === 'Shear' ||
          action === 'Milk'
        ) {
          handleSkillingNpcInteract(world, player, npc, action);
          return;
        }
        if (action === 'Attack') {
          player.combatTargetKind = 'npc';
          player.combatTargetId = npc.id;
          player.manualCastSpell = null;
          return;
        }

        openNpcDialogue(world, player, npc);
        return;
      }

      if (interaction.kind === 'item_on_npc') {
        if (!isValidSlot(interaction.slot, INVENTORY_SIZE)) return;
        const npc = world.getNpcById(interaction.npcId);
        if (!npc || !isNearNpc(player, npc, DEFAULT_INTERACT_REACH)) return;
        world.faceTile(player, npc.x, npc.z);

        if (handleSkillingItemOnNpc(world, player, interaction.slot, npc)) {
          return;
        }

        // Authentic OSRS Banker Un-Noting (with fixed full-stack free+1 slot check)!
        if (npc.archetype.isBanker) {
          if (tryUnnoteItemAtBank(world, player, interaction.slot, 'The banker')) {
            return;
          }
        }

        world.addChat(player, 'Nothing interesting happens.');
        return;
      }

      if (interaction.kind === 'player' && interaction.action === 'Trade') {
        requestTrade(world, player, interaction.playerId);
        return;
      }

      if (interaction.kind === 'spell_npc') {
        const npc = world.getNpcById(interaction.npcId);
        if (npc && !npc.dead && npc.plane === player.plane) {
          player.combatTargetKind = 'npc';
          player.combatTargetId = npc.id;
          player.manualCastSpell = interaction.spellId;
        }
      }
      if (interaction.kind === 'spell_player') {
        const target = world.getPlayerById(interaction.targetPlayerId);
        if (target && !target.dead && target.plane === player.plane) {
          player.combatTargetKind = 'player';
          player.combatTargetId = target.id;
          player.manualCastSpell = interaction.spellId;
        }
      }
    },

    tickPlayerCombatAndSkilling(world: WorldHost, player: ServerPlayer): void {
      tickHomeTeleport(world, player);
      tickPlayerCombat(world, player, handleNpcKilled);
      tickPlayerGravestone(world, player);
      tickSkilling(world, player);
      tickQuestProximityTriggers(world, player);
    },

    tickNpcs(world: WorldHost): void {
      tickNpcsImpl(world);
    },

    tickPrayersAndRegen(world: WorldHost, player: ServerPlayer): void {
      tickPrayersAndRegenImpl(world, player);
    },

    tickWorldSystems(world: WorldHost): void {
      tickTrades(world);
      tickGrandExchange(world);
      tickShops(world);
      tickBonusPoison(world);
      tickWave6Bosses(world);
    },

    onTutorialEvent(
      world: WorldHost,
      player: ServerPlayer,
      event: TutorialEvent
    ): void {
      onTutorialEventImpl(world, player, event);
    },

    onNpcKilled(
      world: WorldHost,
      killer: ServerPlayer,
      npc: ServerNpc
    ): void {
      handleNpcKilled(world, killer, npc);
    },

    onPlayerDeath(
      world: WorldHost,
      player: ServerPlayer,
      killerPlayerId?: number | null
    ): void {
      startPlayerDeath(world, player, killerPlayerId);
    },

    canPassTutorialGate(world, player, wall): boolean {
      return canPassTutorialGateImpl(world, player, wall);
    },

    getHintArrow(player: ServerPlayer) {
      return getPlayerHintArrow(player);
    },
  };
}

// Re-export submodules for direct testing & tooling
export * from './prayer.js';
export * from './magic.js';
export * from './combat.js';
export * from './death.js';
export * from './npcAI.js';
export * from './banking.js';
export * from './trading.js';
export * from './grandExchange.js';
export * from './shops.js';
export * from './tutorial.js';
export * from './quests.js';
export * from './clues.js';
export * from './skilling.js';
export * from './perfCache.js';
export * from './security.js';
export * from './wilderness.js';
export * from './bonus_expansion.js';
export * from './wave6_endgame.js';
