// Complete 9-Stage / 26-Step Authentic Tutorial Island State Machine (tutorialStep 0..25)
// Owned by world-dev (helper for @server-gameplay).

import {
  FEET_COLORS,
  HAIR_COLORS,
  HAIR_STYLE_NAMES,
  LEGS_COLORS,
  LUMBRIDGE_SPAWN,
  SKIN_COLORS,
  TORSO_COLORS,
  type HintArrowState,
  type PlayerAppearance,
  type TutorialStep,
  type WallEdgeDef,
  type WorldObjectDef,
} from '../../shared/types.js';
import {
  TUTORIAL_GRADUATION_KIT,
  getTutorialHintArrow,
} from '../../shared/quests.js';
import { TUTORIAL_ANCHORS } from '../../shared/regions/tutorial.js';
import { DUNGEON_PORTALS } from '../../shared/regions/dungeons.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  TutorialEvent,
  WorldHost,
} from '../types.js';
import { getBuildingById, getBuildingByName } from './perfCache.js';

// ============================================================================
// HELPERS
// ============================================================================

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeAppearance(raw: Partial<PlayerAppearance> | undefined): PlayerAppearance {
  const gender: 0 | 1 = raw?.gender === 1 ? 1 : 0;
  return {
    gender,
    hairStyle: clampInt(raw?.hairStyle, 0, HAIR_STYLE_NAMES.length - 1, 0),
    beardStyle: gender === 1 ? 0 : clampInt(raw?.beardStyle, 0, 2, 0),
    torsoStyle: clampInt(raw?.torsoStyle, 0, 3, 0),
    legsStyle: clampInt(raw?.legsStyle, 0, 3, 0),
    skinColor: clampInt(raw?.skinColor, 0, SKIN_COLORS.length - 1, 2),
    hairColor: clampInt(raw?.hairColor, 0, HAIR_COLORS.length - 1, 0),
    torsoColor: clampInt(raw?.torsoColor, 0, TORSO_COLORS.length - 1, 0),
    legsColor: clampInt(raw?.legsColor, 0, LEGS_COLORS.length - 1, 0),
    feetColor: clampInt(raw?.feetColor, 0, FEET_COLORS.length - 1, 0),
  };
}

function countOwnedItem(world: WorldHost, player: ServerPlayer, itemId: string): number {
  let total = world.countItem(player, itemId, { includeNoted: true });
  for (const stack of Object.values(player.equipment)) {
    if (stack && stack.itemId === itemId) {
      total += stack.qty;
    }
  }
  for (const stack of player.bank.items) {
    if (stack && stack.itemId === itemId) {
      total += stack.qty;
    }
  }
  return total;
}

function ensureItem(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string,
  desiredQty = 1
): boolean {
  const current = countOwnedItem(world, player, itemId);
  if (current >= desiredQty) return false;
  const toGive = desiredQty - current;
  world.giveItem(player, itemId, toGive, { dropIfFull: true });
  world.recalcWeight(player);
  world.sendInventory(player);
  return true;
}

function advanceStep(
  world: WorldHost,
  player: ServerPlayer,
  nextStep: TutorialStep,
  chatMsg?: string
): void {
  if (player.tutorialStep >= nextStep) return;
  player.tutorialStep = nextStep;
  player.dirty = true;
  world.sendTutorialState(player);
  if (chatMsg) {
    world.addChat(player, chatMsg, 'game');
  }
  world.savePlayerDirty(player, false);
}

function completeTutorial(
  world: WorldHost,
  player: ServerPlayer,
  isVeteranSkip: boolean
): void {
  if (player.tutorialStep >= 25 || player.dead || player.activeTradeId) return;

  // Atomically mark tutorial completed FIRST so re-entrant / same-tick duplicate calls are 100% no-op!
  player.makeoverDone = true;
  player.tutorialStep = 25;
  player.tutorialFlags = {};
  player.dirty = true;

  // Cleanly close any open dialogue or modal (Makeover, Bank, Shop, GE, Make-X)
  if (player.activeDialogue) {
    world.sendDialogue(player, null);
  }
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
  world.sendJson(player, { t: 'modal_close' });

  // Detach any Tutorial Island NPC currently targeting this player & reset combat/skilling state
  for (const npc of world.getNearbyNpcs(player.plane, player.x, player.z, 24)) {
    if (npc.combatTargetPlayerId === player.id) {
      npc.combatTargetPlayerId = null;
    }
  }
  player.pendingTeleport = null;
  player.inCombatUntilTick = 0;
  player.stunUntilTick = 0;
  player.bindUntilTick = 0;
  player.actionDelay = 0;
  player.attackDelay = 0;
  player.currentHp = player.skills.hitpoints.level;
  player.skills.hitpoints.boostedLevel = player.currentHp;
  world.clearPlayerActions(player);

  // Teleport to Lumbridge Courtyard BEFORE granting kit so any full-inventory overflow
  // drops safely at the player's feet in Lumbridge (NEVER stranded on Tutorial Island)!
  world.playPlayerAnim(player, 'teleport_cast', 3);
  world.teleportPlayer(
    player,
    LUMBRIDGE_SPAWN.plane,
    LUMBRIDGE_SPAWN.x,
    LUMBRIDGE_SPAWN.z
  );

  if (isVeteranSkip) {
    for (const item of TUTORIAL_GRADUATION_KIT) {
      ensureItem(world, player, item.itemId, item.qty);
    }
  } else {
    // Graduation bonus runes & starter coins (authentic Stage 9 reward)
    const graduationBonus: readonly { itemId: string; qty: number }[] = [
      { itemId: 'air_rune', qty: 25 },
      { itemId: 'mind_rune', qty: 15 },
      { itemId: 'water_rune', qty: 6 },
      { itemId: 'earth_rune', qty: 4 },
      { itemId: 'body_rune', qty: 2 },
      { itemId: 'coins', qty: 25 },
    ];
    for (const item of graduationBonus) {
      world.giveItem(player, item.itemId, item.qty, { dropIfFull: true });
    }
    // Ensure core tools & gear from Tutorial Island aren't missing
    for (const kit of TUTORIAL_GRADUATION_KIT) {
      if (
        kit.itemId === 'air_rune' ||
        kit.itemId === 'mind_rune' ||
        kit.itemId === 'water_rune' ||
        kit.itemId === 'earth_rune' ||
        kit.itemId === 'body_rune' ||
        kit.itemId === 'coins'
      ) {
        continue;
      }
      ensureItem(world, player, kit.itemId, kit.qty);
    }
  }

  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSkills(player);
  world.sendTutorialState(player);
  world.sendSfx(player, 'level_up', LUMBRIDGE_SPAWN.x, LUMBRIDGE_SPAWN.z);
  world.addChat(
    player,
    isVeteranSkip
      ? 'Welcome to Lumbridge! You skipped Tutorial Island and received the standard adventurer starter kit.'
      : 'Welcome to Lumbridge! You have graduated from Tutorial Island. Explore Gielinor, train 20 skills, complete 25 classic quests, and trade at the Grand Exchange!',
    'milestone'
  );
  world.savePlayerDirty(player, true);
}

/**
 * Idempotently skips Tutorial Island and graduates the player directly to
 * Lumbridge Courtyard (450, 825, p0) with the standard starter adventurer kit.
 * Strictly server-authoritative: no-ops if tutorialStep >= 25, player is dead,
 * or player is in an active trade (zero item dupes, even on same-tick spam).
 */
export function skipTutorialToLumbridge(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  if (player.tutorialStep >= 25 || player.dead || player.activeTradeId) return false;
  completeTutorial(world, player, true);
  return true;
}

function checkStep17Complete(world: WorldHost, player: ServerPlayer): void {
  if (player.tutorialStep !== 17) return;
  const f = player.tutorialFlags;
  const daggerEquipped =
    player.equipment.weapon?.itemId === 'bronze_dagger' || Boolean(f.daggerEquipped);
  if (daggerEquipped && f.equipmentOpened) {
    advanceStep(
      world,
      player,
      18,
      'Great! Speak to the Combat Instructor again to receive a Bronze Sword and Wooden Shield.'
    );
  } else {
    world.sendTutorialState(player);
  }
}

function checkStep18Complete(world: WorldHost, player: ServerPlayer): void {
  if (player.tutorialStep !== 18) return;
  const f = player.tutorialFlags;
  const swordEquipped =
    player.equipment.weapon?.itemId === 'bronze_sword' || Boolean(f.swordEquipped);
  const shieldEquipped =
    player.equipment.shield?.itemId === 'wooden_shield' || Boolean(f.shieldEquipped);
  if (swordEquipped && shieldEquipped && f.combatTabOpened) {
    advanceStep(
      world,
      player,
      19,
      'You are ready for battle! Open the Rat Cage gate and slay a Giant Rat with Melee.'
    );
  } else {
    world.sendTutorialState(player);
  }
}

// ============================================================================
// EXPORTED PUBLIC API
// ============================================================================

export function isOnTutorialIsland(player: ServerPlayer): boolean {
  return player.tutorialStep < 25;
}

function hasInvItem(player: ServerPlayer, itemId: string): boolean {
  for (const s of player.inventory) {
    if (s && s.itemId === itemId && s.qty > 0) return true;
  }
  return false;
}

/**
 * Computes the dynamic Tutorial Island hint arrow / flashing tab / item highlight / auto-roof focus state,
 * refining getTutorialHintArrow(step) with player.tutorialFlags & live inventory/equipment so the arrow,
 * flashing inventory items, flashing spells/prayers, and building roof focus always track the exact next sub-objective.
 */
export function getPlayerHintArrow(player: ServerPlayer): HintArrowState {
  const step = player.tutorialStep;
  const base = getTutorialHintArrow(step);
  const f = player.tutorialFlags;

  if (step >= 25 || step === 0) return base;

  // Strip static defaults from base so each dynamic sub-step sets ONLY the exact active highlights/tabs/focus!
  const cleanBase: HintArrowState = {
    ...base,
    tab: undefined,
    npcTypeId: undefined,
    highlightItems: undefined,
    highlightSpell: undefined,
    highlightPrayer: undefined,
    focusNpcTypeId: undefined,
    focusX: undefined,
    focusZ: undefined,
  };

  switch (step) {
    case 1:
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'gielinor_guide',
        ...TUTORIAL_ANCHORS.guide,
        focusNpcTypeId: 'gielinor_guide',
        focusX: TUTORIAL_ANCHORS.guide.x,
        focusZ: TUTORIAL_ANCHORS.guide.z,
      };

    case 2:
      if (!f.settingsOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'settings',
          ...TUTORIAL_ANCHORS.guideDoor,
          focusNpcTypeId: 'gielinor_guide',
          focusX: TUTORIAL_ANCHORS.guide.x,
          focusZ: TUTORIAL_ANCHORS.guide.z,
          instruction: 'Click the flashing Settings wrench icon in your interface.',
        };
      }
      if (!f.guideConfirmedSettings) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'gielinor_guide',
          ...TUTORIAL_ANCHORS.guide,
          focusNpcTypeId: 'gielinor_guide',
          focusX: TUTORIAL_ANCHORS.guide.x,
          focusZ: TUTORIAL_ANCHORS.guide.z,
          instruction: 'Talk to the Gielinor Guide again to continue.',
        };
      }
      return {
        ...cleanBase,
        type: 'tile',
        ...TUTORIAL_ANCHORS.guideDoor,
        focusX: TUTORIAL_ANCHORS.guide.x,
        focusZ: TUTORIAL_ANCHORS.guide.z,
        instruction: 'Open and walk through the east door to leave the house.',
      };

    case 3:
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'survival_expert',
        ...TUTORIAL_ANCHORS.survivalExpert,
      };

    case 4:
      if (!f.treeChopped || !hasInvItem(player, 'logs')) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.tree,
          highlightItems: ['bronze_axe'],
          instruction: 'Chop down a Tree to collect Logs.',
        };
      }
      return {
        ...cleanBase,
        type: 'tab',
        tab: 'inventory',
        ...TUTORIAL_ANCHORS.tree,
        highlightItems: ['tinderbox', 'logs'],
        instruction: 'Use your Tinderbox on your Logs to light a fire.',
      };

    case 5:
      if (!f.skillsOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'skills',
          ...TUTORIAL_ANCHORS.survivalExpert,
          instruction: 'Click the flashing Skills tab to view your stats.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'survival_expert',
        ...TUTORIAL_ANCHORS.survivalExpert,
        instruction: 'Talk to the Survival Expert again for a Small Fishing Net.',
      };

    case 6:
      if (!f.fishCaught || !hasInvItem(player, 'raw_shrimps')) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.fishingSpot,
          highlightItems: ['small_fishing_net'],
          instruction: 'Click the Net Fishing Spot to catch Raw Shrimps.',
        };
      }
      return {
        ...cleanBase,
        type: 'tab',
        tab: 'inventory',
        x: 731,
        z: 980,
        plane: 0,
        highlightItems: ['raw_shrimps'],
        instruction: 'Use your Raw Shrimps on a fire to cook them.',
      };

    case 7:
      return {
        ...cleanBase,
        type: 'tile',
        ...TUTORIAL_ANCHORS.survivalGate,
        focusNpcTypeId: 'master_chef',
        focusX: TUTORIAL_ANCHORS.chef.x,
        focusZ: TUTORIAL_ANCHORS.chef.z,
        instruction: "Open the wooden gate west of the glade and enter the Master Chef's kitchen.",
      };

    case 8:
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'master_chef',
        ...TUTORIAL_ANCHORS.chef,
        focusNpcTypeId: 'master_chef',
        focusX: TUTORIAL_ANCHORS.chef.x,
        focusZ: TUTORIAL_ANCHORS.chef.z,
      };

    case 9:
      if (!f.doughMade || !hasInvItem(player, 'bread_dough')) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'inventory',
          ...TUTORIAL_ANCHORS.chefRange,
          highlightItems: ['pot_of_flour', 'bucket_of_water'],
          focusNpcTypeId: 'master_chef',
          focusX: TUTORIAL_ANCHORS.chef.x,
          focusZ: TUTORIAL_ANCHORS.chef.z,
          instruction: 'Use the Pot of Flour on the Bucket of Water to make Bread Dough.',
        };
      }
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.chefRange,
        highlightItems: ['bread_dough'],
        focusNpcTypeId: 'master_chef',
        focusX: TUTORIAL_ANCHORS.chef.x,
        focusZ: TUTORIAL_ANCHORS.chef.z,
        instruction: 'Use your Bread Dough on the Cooking Range to bake Bread.',
      };

    case 10:
      if (!f.runOrEmoteDone) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'emotes',
          ...TUTORIAL_ANCHORS.chefSouthDoor,
          focusNpcTypeId: 'master_chef',
          focusX: TUTORIAL_ANCHORS.chef.x,
          focusZ: TUTORIAL_ANCHORS.chef.z,
          instruction: 'Toggle Run ON (or open the Emotes tab and perform an emote).',
        };
      }
      return {
        ...cleanBase,
        type: 'tile',
        ...TUTORIAL_ANCHORS.chefSouthDoor,
        focusNpcTypeId: 'quest_guide',
        focusX: TUTORIAL_ANCHORS.questGuide.x,
        focusZ: TUTORIAL_ANCHORS.questGuide.z,
        instruction: "Exit through the west kitchen door and follow the north trail to the Quest Guide's house.",
      };

    case 11:
      if (!f.questGuideTalked1) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'quest_guide',
          ...TUTORIAL_ANCHORS.questGuide,
          focusNpcTypeId: 'quest_guide',
          focusX: TUTORIAL_ANCHORS.questGuide.x,
          focusZ: TUTORIAL_ANCHORS.questGuide.z,
          instruction: 'Talk to the Quest Guide.',
        };
      }
      if (!f.questsOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'quests',
          ...TUTORIAL_ANCHORS.questGuide,
          focusNpcTypeId: 'quest_guide',
          focusX: TUTORIAL_ANCHORS.questGuide.x,
          focusZ: TUTORIAL_ANCHORS.questGuide.z,
          instruction: 'Click the flashing Quests tab to open your Quest Journal.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'quest_guide',
        ...TUTORIAL_ANCHORS.questGuide,
        focusNpcTypeId: 'quest_guide',
        focusX: TUTORIAL_ANCHORS.questGuide.x,
        focusZ: TUTORIAL_ANCHORS.questGuide.z,
        instruction: 'Speak to the Quest Guide again to unlock the cavern ladder.',
      };

    case 12:
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.cavernLadderDown,
        focusNpcTypeId: 'quest_guide',
        focusX: TUTORIAL_ANCHORS.questGuide.x,
        focusZ: TUTORIAL_ANCHORS.questGuide.z,
      };

    case 13:
      if (!f.miningTalked1) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'mining_instructor',
          ...TUTORIAL_ANCHORS.miningInstructor,
          instruction: 'Talk to the Mining Instructor.',
        };
      }
      if (!f.tinProspected) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.tinRock,
          instruction: 'Right-click Prospect on a Tin rock.',
        };
      }
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.copperRock,
        instruction: 'Right-click Prospect on a Copper rock.',
      };

    case 14:
      if (!f.miningTalked2) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'mining_instructor',
          ...TUTORIAL_ANCHORS.miningInstructor,
          instruction: 'Talk to the Mining Instructor to receive a Bronze Pickaxe.',
        };
      }
      if (!f.tinMined) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.tinRock,
          highlightItems: ['bronze_pickaxe'],
          instruction: 'Mine 1 Tin Ore from the Tin rocks.',
        };
      }
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.copperRock,
        highlightItems: ['bronze_pickaxe'],
        instruction: 'Mine 1 Copper Ore from the Copper rocks.',
      };

    case 15:
      if (!f.bronzeSmelted) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.furnace,
          highlightItems: ['tin_ore', 'copper_ore'],
          instruction: 'Smelt your Tin and Copper ores into a Bronze Bar at the Furnace.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'mining_instructor',
        ...TUTORIAL_ANCHORS.miningInstructor,
        instruction: 'Talk to the Mining Instructor to receive a Hammer.',
      };

    case 16:
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.anvil,
        highlightItems: ['bronze_bar', 'hammer'],
      };

    case 17:
      if (!f.combatTalked1) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'combat_instructor',
          ...TUTORIAL_ANCHORS.combatInstructor,
          instruction: 'Pass the east cavern gate and talk to the Combat Instructor.',
        };
      }
      if (!f.equipmentOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'equipment',
          ...TUTORIAL_ANCHORS.combatInstructor,
          instruction: 'Click the flashing Worn Equipment tab.',
        };
      }
      return {
        ...cleanBase,
        type: 'tab',
        tab: 'inventory',
        ...TUTORIAL_ANCHORS.combatInstructor,
        highlightItems: ['bronze_dagger'],
        instruction: 'Equip your Bronze Dagger from your Inventory.',
      };

    case 18: {
      if (!f.combatTalked2) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'combat_instructor',
          ...TUTORIAL_ANCHORS.combatInstructor,
          instruction: 'Talk to the Combat Instructor for a Bronze Sword and Wooden Shield.',
        };
      }
      const missingMelee: string[] = [];
      if (player.equipment.weapon?.itemId !== 'bronze_sword') missingMelee.push('bronze_sword');
      if (player.equipment.shield?.itemId !== 'wooden_shield') missingMelee.push('wooden_shield');
      if (missingMelee.length > 0) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'inventory',
          ...TUTORIAL_ANCHORS.combatInstructor,
          highlightItems: missingMelee,
          instruction: 'Wield your Bronze Sword and Wooden Shield.',
        };
      }
      return {
        ...cleanBase,
        type: 'tab',
        tab: 'combat',
        ...TUTORIAL_ANCHORS.combatInstructor,
        instruction: 'Click the flashing Combat Options tab to inspect attack styles.',
      };
    }

    case 19: {
      if (!f.meleeRatKilled) {
        const missingMelee: string[] = [];
        if (player.equipment.weapon?.itemId !== 'bronze_sword') missingMelee.push('bronze_sword');
        if (player.equipment.shield?.itemId !== 'wooden_shield') missingMelee.push('wooden_shield');
        return {
          ...cleanBase,
          type: 'tile',
          ...TUTORIAL_ANCHORS.ratGate,
          highlightItems: missingMelee.length > 0 ? missingMelee : undefined,
          instruction: 'Open the Rat Cage gate and slay a Giant Rat with Melee.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'combat_instructor',
        ...TUTORIAL_ANCHORS.combatInstructor,
        instruction: 'Return to the Combat Instructor for your Shortbow and Bronze Arrows.',
      };
    }

    case 20: {
      if (!f.rangedRatKilled) {
        const missingRanged: string[] = [];
        if (player.equipment.weapon?.itemId !== 'shortbow') missingRanged.push('shortbow');
        if (player.equipment.ammo?.itemId !== 'bronze_arrow') missingRanged.push('bronze_arrow');
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'giant_rat',
          x: TUTORIAL_ANCHORS.ratGate.x,
          z: TUTORIAL_ANCHORS.ratGate.z + 3,
          plane: TUTORIAL_ANCHORS.ratGate.plane,
          highlightItems: missingRanged.length > 0 ? missingRanged : undefined,
          instruction:
            'Equip your Shortbow and Bronze Arrows and shoot a Giant Rat from OUTSIDE the cage fence.',
        };
      }
      return {
        ...cleanBase,
        type: 'object',
        ...TUTORIAL_ANCHORS.cavernLadderUp,
        instruction: 'Climb the exit ladder in the south-east corner of the cavern.',
      };
    }

    case 21:
      if (!f.bankOpened) {
        return {
          ...cleanBase,
          type: 'object',
          ...TUTORIAL_ANCHORS.bankBooth,
          focusNpcTypeId: 'account_guide',
          focusX: TUTORIAL_ANCHORS.bankBooth.x,
          focusZ: TUTORIAL_ANCHORS.bankBooth.z,
          instruction: 'Click a Bank Booth to inspect your 400-slot Bank.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'account_guide',
        ...TUTORIAL_ANCHORS.accountGuide,
        focusNpcTypeId: 'account_guide',
        focusX: TUTORIAL_ANCHORS.accountGuide.x,
        focusZ: TUTORIAL_ANCHORS.accountGuide.z,
        instruction: 'Close the bank, pass the east door, and talk to the Account Guide.',
      };

    case 22:
      return {
        ...cleanBase,
        type: 'tile',
        ...TUTORIAL_ANCHORS.brotherBrace,
        focusNpcTypeId: 'brother_brace',
        focusX: TUTORIAL_ANCHORS.brotherBrace.x,
        focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
      };

    case 23:
      if (!f.braceTalked1) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'brother_brace',
          ...TUTORIAL_ANCHORS.brotherBrace,
          focusNpcTypeId: 'brother_brace',
          focusX: TUTORIAL_ANCHORS.brotherBrace.x,
          focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
          instruction: 'Talk to Brother Brace inside the Chapel.',
        };
      }
      if (!f.prayerOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'prayer',
          ...TUTORIAL_ANCHORS.brotherBrace,
          highlightPrayer: 'thick_skin',
          focusNpcTypeId: 'brother_brace',
          focusX: TUTORIAL_ANCHORS.brotherBrace.x,
          focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
          instruction: 'Click the flashing Prayer tab, then speak to Brother Brace again.',
        };
      }
      if (!f.braceTalked2) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'brother_brace',
          ...TUTORIAL_ANCHORS.brotherBrace,
          focusNpcTypeId: 'brother_brace',
          focusX: TUTORIAL_ANCHORS.brotherBrace.x,
          focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
          instruction: 'Speak to Brother Brace again.',
        };
      }
      if (!f.friendsOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'friends',
          ...TUTORIAL_ANCHORS.brotherBrace,
          focusNpcTypeId: 'brother_brace',
          focusX: TUTORIAL_ANCHORS.brotherBrace.x,
          focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
          instruction: 'Click the flashing Friends tab, then speak to Brother Brace again.',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'brother_brace',
        ...TUTORIAL_ANCHORS.brotherBrace,
        focusNpcTypeId: 'brother_brace',
        focusX: TUTORIAL_ANCHORS.brotherBrace.x,
        focusZ: TUTORIAL_ANCHORS.brotherBrace.z,
        instruction: 'Speak to Brother Brace to unlock the west chapel door.',
      };

    case 24:
      if (!f.magicTalked1) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'magic_instructor',
          ...TUTORIAL_ANCHORS.magicInstructor,
          focusNpcTypeId: 'magic_instructor',
          focusX: TUTORIAL_ANCHORS.magicInstructor.x,
          focusZ: TUTORIAL_ANCHORS.magicInstructor.z,
          instruction: 'Follow the south-east path and talk to the Magic Instructor.',
        };
      }
      if (!f.magicOpened) {
        return {
          ...cleanBase,
          type: 'tab',
          tab: 'magic',
          ...TUTORIAL_ANCHORS.magicInstructor,
          focusNpcTypeId: 'magic_instructor',
          focusX: TUTORIAL_ANCHORS.magicInstructor.x,
          focusZ: TUTORIAL_ANCHORS.magicInstructor.z,
          instruction: 'Click the flashing Magic Spellbook tab, then speak to the Magic Instructor.',
        };
      }
      if (!f.magicRunesGiven) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'magic_instructor',
          ...TUTORIAL_ANCHORS.magicInstructor,
          focusNpcTypeId: 'magic_instructor',
          focusX: TUTORIAL_ANCHORS.magicInstructor.x,
          focusZ: TUTORIAL_ANCHORS.magicInstructor.z,
          instruction: 'Talk to the Magic Instructor to receive Air and Mind runes.',
        };
      }
      if (!f.windStrikeCast) {
        return {
          ...cleanBase,
          type: 'npc',
          npcTypeId: 'chicken',
          ...TUTORIAL_ANCHORS.chickenPen,
          highlightSpell: 'wind_strike',
          highlightItems: ['air_rune', 'mind_rune'],
          focusNpcTypeId: 'magic_instructor',
          focusX: TUTORIAL_ANCHORS.magicInstructor.x,
          focusZ: TUTORIAL_ANCHORS.magicInstructor.z,
          instruction: 'Cast Wind Strike from your Spellbook on a Chicken across the fence!',
        };
      }
      return {
        ...cleanBase,
        type: 'npc',
        npcTypeId: 'magic_instructor',
        ...TUTORIAL_ANCHORS.magicInstructor,
        focusNpcTypeId: 'magic_instructor',
        focusX: TUTORIAL_ANCHORS.magicInstructor.x,
        focusZ: TUTORIAL_ANCHORS.magicInstructor.z,
        instruction: 'Talk to the Magic Instructor to teleport to Lumbridge!',
      };

    default:
      return base;
  }
}

/**
 * Checks whether a player is allowed to pass a Tutorial Island door or gate.
 */
export function canPassTutorialGate(
  world: WorldHost,
  player: ServerPlayer,
  wall: WallEdgeDef
): boolean {
  if (player.tutorialStep >= 25) return true;

  // Stage 1 East Door (TUTORIAL_ANCHORS.guideDoor, E)
  if (
    wall.x === TUTORIAL_ANCHORS.guideDoor.x &&
    wall.z === TUTORIAL_ANCHORS.guideDoor.z &&
    wall.edge === 'E'
  ) {
    if (player.tutorialStep >= 3) return true;
    if (player.tutorialStep < 2) {
      world.addChat(player, 'Talk to the Gielinor Guide before leaving the house.', 'game');
      return false;
    }
    if (!player.tutorialFlags.settingsOpened) {
      world.addChat(player, 'Click the flashing Settings wrench icon first.', 'game');
      return false;
    }
    if (!player.tutorialFlags.guideConfirmedSettings) {
      world.addChat(player, 'Talk to the Gielinor Guide once more before exiting.', 'game');
      return false;
    }
    return true;
  }

  // Stage 2 Survival Glade West Gate (TUTORIAL_ANCHORS.survivalGate, W) & Chef Entry Door (E)
  if (
    (wall.x === TUTORIAL_ANCHORS.survivalGate.x &&
      wall.z === TUTORIAL_ANCHORS.survivalGate.z &&
      wall.edge === 'W') ||
    (wall.x === TUTORIAL_ANCHORS.chefEntryDoor.x &&
      wall.z === TUTORIAL_ANCHORS.chefEntryDoor.z &&
      wall.edge === 'E')
  ) {
    if (player.tutorialStep >= 7) return true;
    world.addChat(
      player,
      'Complete your woodcutting, firemaking, fishing, and cooking lessons before passing this gate.',
      'game'
    );
    return false;
  }

  // Stage 3 Master Chef West Exit Door (TUTORIAL_ANCHORS.chefSouthDoor, W) & Quest House Entry Door (S)
  if (
    (wall.x === TUTORIAL_ANCHORS.chefSouthDoor.x &&
      wall.z === TUTORIAL_ANCHORS.chefSouthDoor.z &&
      wall.edge === 'W') ||
    (wall.x === TUTORIAL_ANCHORS.questDoor.x &&
      wall.z === TUTORIAL_ANCHORS.questDoor.z &&
      wall.edge === 'S')
  ) {
    if (player.tutorialStep >= 11) return true;
    if (player.tutorialStep === 10 && player.tutorialFlags.runOrEmoteDone) return true;
    world.addChat(
      player,
      player.tutorialStep < 10
        ? 'Finish baking bread with the Master Chef before leaving the kitchen.'
        : 'Toggle Run ON or open the Emotes tab before exiting through the west kitchen door.',
      'game'
    );
    return false;
  }

  // Stage 5 Cavern East Gate (TUTORIAL_ANCHORS.cavernGate, E)
  if (
    wall.x === TUTORIAL_ANCHORS.cavernGate.x &&
    wall.z === TUTORIAL_ANCHORS.cavernGate.z &&
    wall.edge === 'E'
  ) {
    if (player.tutorialStep >= 17) return true;
    world.addChat(
      player,
      'Finish prospecting, mining, smelting, and smithing a Bronze Dagger first.',
      'game'
    );
    return false;
  }

  // Stage 6 Rat Cage Gate (TUTORIAL_ANCHORS.ratGate, N)
  if (
    wall.x === TUTORIAL_ANCHORS.ratGate.x &&
    wall.z === TUTORIAL_ANCHORS.ratGate.z &&
    wall.edge === 'N'
  ) {
    if (player.tutorialStep >= 19) return true;
    world.addChat(
      player,
      'Speak with the Combat Instructor and equip your sword and shield first.',
      'game'
    );
    return false;
  }

  // Stage 7 Partition Door into Account Guide office (TUTORIAL_ANCHORS.accountGuideDoor, E)
  if (
    wall.tutorialGateStep === 21 ||
    (wall.x === TUTORIAL_ANCHORS.accountGuideDoor.x &&
      wall.z === TUTORIAL_ANCHORS.accountGuideDoor.z &&
      wall.edge === 'E')
  ) {
    if (player.tutorialStep >= 22 || player.x > wall.x) return true;
    if (player.tutorialStep === 21 && !player.tutorialFlags.bankOpened) {
      world.addChat(
        player,
        'Click a Bank Booth to inspect your Bank before speaking to the Account Guide.',
        'game'
      );
      return false;
    }
    return true;
  }

  // Stage 7 South Bank Door & Chapel Entry Door (tutorialGateStep === 22)
  if (
    (wall.x === TUTORIAL_ANCHORS.bankExitDoor.x &&
      wall.z === TUTORIAL_ANCHORS.bankExitDoor.z &&
      wall.edge === 'S') ||
    (wall.x === TUTORIAL_ANCHORS.chapelEntryDoor.x &&
      wall.z === TUTORIAL_ANCHORS.chapelEntryDoor.z &&
      wall.edge === 'N') ||
    (wall.tutorialGateStep === 22 && wall.edge === 'S')
  ) {
    if (player.tutorialStep >= 22) return true;
    world.addChat(player, 'Speak to the Account Guide before leaving the bank.', 'game');
    return false;
  }

  // Stage 8 Chapel West Exit Door (TUTORIAL_ANCHORS.chapelExitDoor, W)
  if (
    wall.x === TUTORIAL_ANCHORS.chapelExitDoor.x &&
    wall.z === TUTORIAL_ANCHORS.chapelExitDoor.z &&
    wall.edge === 'W'
  ) {
    if (player.tutorialStep >= 24) return true;
    world.addChat(
      player,
      'Finish speaking with Brother Brace before leaving the chapel.',
      'game'
    );
    return false;
  }

  // Generic tutorialGateStep enforcement
  if (wall.tutorialGateStep !== undefined && player.tutorialStep < wall.tutorialGateStep) {
    world.addChat(player, 'You must finish your current Tutorial Island lesson first.', 'game');
    return false;
  }

  return true;
}

/**
 * Checks whether a player can climb a Tutorial Island transition ladder.
 * Blocks the Cavern Exit Ladder until rangedRatKilled is true!
 */
export function canUseTutorialTransition(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef
): boolean {
  if (player.tutorialStep >= 25) return true;
  const tr = obj.transition;
  if (!tr) return true;

  if (tr.tutorialMinStep !== undefined && player.tutorialStep < tr.tutorialMinStep) {
    world.addChat(player, 'You must finish your current lesson before using this ladder.', 'game');
    return false;
  }

  if (
    (obj.tutorialTag === 'tutorial_ladder_up' ||
      (obj.x === DUNGEON_PORTALS.tutorialCave.ladderToBank.x &&
        obj.z === DUNGEON_PORTALS.tutorialCave.ladderToBank.z)) &&
    player.tutorialStep === 20 &&
    !player.tutorialFlags.rangedRatKilled
  ) {
    world.addChat(
      player,
      'You must slay a Giant Rat using Ranged (Shortbow & Bronze Arrows) before climbing up!',
      'game'
    );
    return false;
  }

  return true;
}

/**
 * Handles tutorial-specific C2S messages:
 * makeover_accept, tutorial_tab_opened, tutorial_veteran_skip.
 */
export function handleTutorialMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'makeover_accept') {
    player.appearance = sanitizeAppearance(msg.appearance);
    player.makeoverDone = true;
    player.metaVersion = ((player.metaVersion + 1) & 0xffff) || 1;
    player.metaSlab = null;
    world.sendJson(player, {
      t: 'state_sync',
      state: { appearance: player.appearance },
    });
    if (player.tutorialStep === 0) {
      player.tutorialStep = 1;
      world.addChat(
        player,
        'Welcome to Open OldRune! Talk to the Gielinor Guide to begin your adventure.',
        'game'
      );
    }
    world.sendTutorialState(player);
    world.savePlayerDirty(player, true);
    return true;
  }

  if (msg.t === 'tutorial_tab_opened') {
    onTutorialEvent(world, player, { kind: 'tab_opened', tab: msg.tab });
    return true;
  }

  if (msg.t === 'tutorial_veteran_skip' || msg.t === 'skip_tutorial') {
    skipTutorialToLumbridge(world, player);
    return true;
  }

  return false;
}

/**
 * Processes every gameplay / UI event fired while on Tutorial Island.
 */
export function onTutorialEvent(
  world: WorldHost,
  player: ServerPlayer,
  event: TutorialEvent
): void {
  if (player.tutorialStep >= 25) return;
  const step = player.tutorialStep;
  const f = player.tutorialFlags;

  switch (event.kind) {
    case 'makeover_accepted':
      if (step === 0) {
        player.makeoverDone = true;
        advanceStep(world, player, 1);
      }
      break;

    case 'tab_opened':
      if (step === 2 && event.tab === 'settings') {
        if (!f.settingsOpened) {
          f.settingsOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          world.addChat(
            player,
            'Great! Now talk to the Gielinor Guide again to continue.',
            'game'
          );
        }
      } else if (step === 5 && event.tab === 'skills') {
        if (!f.skillsOpened) {
          f.skillsOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          world.addChat(
            player,
            'Speak to the Survival Expert again to receive your Small Fishing Net.',
            'game'
          );
        }
      } else if (step === 10 && event.tab === 'emotes') {
        if (!f.runOrEmoteDone) {
          f.runOrEmoteDone = true;
          player.dirty = true;
          world.sendTutorialState(player);
          world.addChat(
            player,
            "The west kitchen door is now unlocked! Exit and follow the north trail to the Quest Guide's house.",
            'game'
          );
        }
      } else if (step === 11 && event.tab === 'quests') {
        if (!f.questsOpened) {
          f.questsOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          if (f.questGuideTalked1) {
            world.addChat(
              player,
              'Now speak to the Quest Guide again to unlock the cavern ladder.',
              'game'
            );
          }
        }
      } else if (step === 17 && event.tab === 'equipment') {
        if (!f.equipmentOpened) {
          f.equipmentOpened = true;
          player.dirty = true;
        }
        checkStep17Complete(world, player);
      } else if (step === 18 && event.tab === 'combat') {
        if (!f.combatTabOpened) {
          f.combatTabOpened = true;
          player.dirty = true;
        }
        checkStep18Complete(world, player);
      } else if (step === 23 && event.tab === 'prayer') {
        if (!f.prayerOpened) {
          f.prayerOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          if (f.braceTalked1) {
            world.addChat(player, 'Speak to Brother Brace again to learn about Friends.', 'game');
          }
        }
      } else if (step === 23 && event.tab === 'friends') {
        if (f.prayerOpened && !f.friendsOpened) {
          f.friendsOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          if (f.braceTalked2) {
            world.addChat(player, 'Speak to Brother Brace once more to move on.', 'game');
          }
        }
      } else if (step === 24 && event.tab === 'magic') {
        if (!f.magicOpened) {
          f.magicOpened = true;
          player.dirty = true;
          world.sendTutorialState(player);
          if (f.magicTalked1) {
            world.addChat(
              player,
              'Speak to the Magic Instructor again to receive your first Runes!',
              'game'
            );
          }
        }
      }
      break;

    case 'run_toggled':
    case 'emote_performed':
      if (step === 10 && !f.runOrEmoteDone) {
        f.runOrEmoteDone = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          "The west kitchen door is now unlocked! Exit and follow the north trail to the Quest Guide's house.",
          'game'
        );
      }
      break;

    case 'tree_chopped':
      if (step === 4) {
        f.treeChopped = true;
        if (f.fireLit) {
          advanceStep(
            world,
            player,
            5,
            'Well done! Click the flashing Skills tab to check your Woodcutting and Firemaking levels.'
          );
        } else {
          world.sendTutorialState(player);
          world.addChat(player, 'Now use your Tinderbox on the Logs to light a fire!', 'game');
        }
      }
      break;

    case 'fire_lit':
      if (step === 4) {
        f.fireLit = true;
        if (f.treeChopped || player.skills.woodcutting.xpTenths > 0) {
          advanceStep(
            world,
            player,
            5,
            'Well done! Click the flashing Skills tab to check your Woodcutting and Firemaking levels.'
          );
        } else {
          world.sendTutorialState(player);
        }
      }
      break;

    case 'fish_caught':
      if (step === 6) {
        f.fishCaught = true;
        if (f.shrimpCooked) {
          advanceStep(
            world,
            player,
            7,
            'Survival training complete! Open the wooden gate to the west.'
          );
        } else {
          world.sendTutorialState(player);
          world.addChat(
            player,
            'Now use your Raw Shrimps on your fire (or light a fresh fire) to cook them!',
            'game'
          );
        }
      }
      break;

    case 'food_cooked':
      if (step === 6 && event.itemId === 'shrimps') {
        f.shrimpCooked = true;
        if (f.fishCaught || player.skills.fishing.xpTenths > 0) {
          advanceStep(
            world,
            player,
            7,
            'Survival training complete! Open the wooden gate west of the glade.'
          );
        } else {
          world.sendTutorialState(player);
        }
      } else if (step === 9 && event.itemId === 'bread') {
        f.breadCooked = true;
        advanceStep(
          world,
          player,
          10,
          'Delicious! Toggle Run ON (or open the Emotes tab), then exit the west kitchen door.'
        );
      }
      break;

    case 'dough_made':
      if (step === 9) {
        f.doughMade = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          'Now use your Bread Dough on the Cooking Range to bake Bread!',
          'game'
        );
      }
      break;

    case 'rock_prospected':
      if (step === 13) {
        if (event.resourceType === 'tin') f.tinProspected = true;
        if (event.resourceType === 'copper') f.copperProspected = true;
        if (f.tinProspected && f.copperProspected) {
          advanceStep(
            world,
            player,
            14,
            'You prospected both Tin and Copper! Speak to the Mining Instructor for a Bronze Pickaxe.'
          );
        } else {
          world.sendTutorialState(player);
        }
      }
      break;

    case 'ore_mined':
      if (step === 14) {
        if (event.itemId === 'tin_ore') f.tinMined = true;
        if (event.itemId === 'copper_ore') f.copperMined = true;
        const hasTin = f.tinMined || countOwnedItem(world, player, 'tin_ore') > 0;
        const hasCopper = f.copperMined || countOwnedItem(world, player, 'copper_ore') > 0;
        if (hasTin && hasCopper) {
          advanceStep(
            world,
            player,
            15,
            'You mined Tin and Copper! Smelt them into a Bronze Bar at the Furnace.'
          );
        } else {
          world.sendTutorialState(player);
        }
      }
      break;

    case 'bar_smelted':
      if (step === 15 && event.itemId === 'bronze_bar') {
        f.bronzeSmelted = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          'Nice Bronze Bar! Talk to the Mining Instructor again to receive a Hammer.',
          'game'
        );
      }
      break;

    case 'item_smithed':
      if (step === 16 && event.itemId === 'bronze_dagger') {
        advanceStep(
          world,
          player,
          17,
          'You forged a Bronze Dagger! Pass through the eastern cavern gate to meet the Combat Instructor.'
        );
      }
      break;

    case 'item_equipped':
      if (step === 17 && event.itemId === 'bronze_dagger') {
        f.daggerEquipped = true;
        player.dirty = true;
        checkStep17Complete(world, player);
      } else if (step === 18) {
        if (event.itemId === 'bronze_sword') f.swordEquipped = true;
        if (event.itemId === 'wooden_shield') f.shieldEquipped = true;
        player.dirty = true;
        checkStep18Complete(world, player);
      } else if (step === 19 || step === 20) {
        // Refresh flashing highlightItems dynamically as Shortbow/Bronze Arrows/Melee gear are equipped!
        world.sendTutorialState(player);
      }
      break;

    case 'rat_killed':
      if (step === 19 && event.style === 'melee') {
        f.meleeRatKilled = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          'Well fought! Exit the cage and talk to the Combat Instructor for Ranged gear.',
          'game'
        );
      } else if (step === 20 && event.style === 'ranged') {
        f.rangedRatKilled = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          'Bullseye! Climb the exit ladder in the south-east corner of the cavern.',
          'game'
        );
      }
      break;

    case 'bank_opened':
      if (step === 21) {
        f.bankOpened = true;
        world.sendTutorialState(player);
      }
      break;

    case 'bank_closed':
      if (step === 21) {
        f.bankClosed = true;
        world.sendTutorialState(player);
        if (f.bankOpened) {
          world.addChat(
            player,
            'Now pass through the east partition door and speak with the Account Guide.',
            'game'
          );
        }
      }
      break;

    case 'wind_strike_cast':
      if (step === 24) {
        f.windStrikeCast = true;
        world.sendTutorialState(player);
        world.addChat(
          player,
          'Excellent spellcasting! Talk to the Magic Instructor to travel to Lumbridge.',
          'game'
        );
      }
      break;

    case 'door_passed': {
      const wall = world.map.wallsById.get(event.wallId);
      if (!wall) break;
      const bName =
        wall.buildingId > 0
          ? getBuildingById(world.map, wall.buildingId)?.name
          : undefined;

      if (
        step === 2 &&
        wall.x === TUTORIAL_ANCHORS.guideDoor.x &&
        wall.z === TUTORIAL_ANCHORS.guideDoor.z
      ) {
        advanceStep(world, player, 3, 'Walk east and talk to the Survival Expert.');
      } else if (
        step === 7 &&
        ((wall.x === TUTORIAL_ANCHORS.survivalGate.x &&
          wall.z === TUTORIAL_ANCHORS.survivalGate.z) ||
          (wall.x === TUTORIAL_ANCHORS.chefEntryDoor.x &&
            wall.z === TUTORIAL_ANCHORS.chefEntryDoor.z) ||
          bName === "Master Chef's Kitchen")
      ) {
        advanceStep(world, player, 8, 'Talk to the Master Chef inside the kitchen.');
      } else if (
        step === 10 &&
        f.runOrEmoteDone &&
        ((wall.x === TUTORIAL_ANCHORS.chefSouthDoor.x &&
          wall.z === TUTORIAL_ANCHORS.chefSouthDoor.z) ||
          (wall.x === TUTORIAL_ANCHORS.questDoor.x &&
            wall.z === TUTORIAL_ANCHORS.questDoor.z) ||
          bName === "Quest Guide's House")
      ) {
        advanceStep(world, player, 11, 'Talk to the Quest Guide inside his house.');
      } else if (
        step === 22 &&
        (wall.tutorialGateStep === 22 ||
          (wall.x === TUTORIAL_ANCHORS.bankExitDoor.x &&
            wall.z === TUTORIAL_ANCHORS.bankExitDoor.z) ||
          (wall.x === TUTORIAL_ANCHORS.chapelEntryDoor.x &&
            wall.z === TUTORIAL_ANCHORS.chapelEntryDoor.z) ||
          bName === 'Tutorial Chapel')
      ) {
        advanceStep(world, player, 23, 'Talk to Brother Brace inside the Chapel.');
      }
      break;
    }

    case 'ladder_used': {
      const obj = world.map.objectsById.get(event.objectId);
      if (!obj) break;
      if (
        step === 12 &&
        (obj.tutorialTag === 'tutorial_ladder_down' ||
          (obj.x === TUTORIAL_ANCHORS.cavernLadderDown.x &&
            obj.z === TUTORIAL_ANCHORS.cavernLadderDown.z))
      ) {
        advanceStep(
          world,
          player,
          13,
          'Welcome to the Tutorial Cavern! Talk to the Mining Instructor.'
        );
      } else if (
        step === 20 &&
        (obj.tutorialTag === 'tutorial_ladder_up' ||
          (obj.x === DUNGEON_PORTALS.tutorialCave.ladderToBank.x &&
            obj.z === DUNGEON_PORTALS.tutorialCave.ladderToBank.z))
      ) {
        if (!f.rangedRatKilled) {
          // Guard in case transition ran before canUseTutorialTransition was consulted
          world.teleportPlayer(
            player,
            DUNGEON_PORTALS.tutorialCave.ladderToBank.plane,
            DUNGEON_PORTALS.tutorialCave.ladderToBank.x - 1,
            DUNGEON_PORTALS.tutorialCave.ladderToBank.z
          );
          world.addChat(
            player,
            'You must slay a Giant Rat with your Shortbow & Bronze Arrows before climbing up!',
            'game'
          );
        } else {
          advanceStep(
            world,
            player,
            21,
            'Welcome to the Tutorial Island Bank! Click a Bank Booth to inspect your bank.'
          );
        }
      }
      break;
    }

    case 'entered_zone': {
      const { x, z } = event;
      const inBuilding = (name: string) => {
        const b = getBuildingByName(world.map, name);
        return b ? x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ : false;
      };
      if (
        step === 2 &&
        x > TUTORIAL_ANCHORS.guideDoor.x &&
        x <= TUTORIAL_ANCHORS.fishingSpot.x + 8 &&
        z >= TUTORIAL_ANCHORS.guideDoor.z - 2 &&
        z <= TUTORIAL_ANCHORS.survivalGate.z + 6 &&
        !inBuilding('Gielinor Guide House') &&
        !inBuilding("Quest Guide's House")
      ) {
        advanceStep(world, player, 3, 'Walk east and talk to the Survival Expert.');
      } else if (
        step === 7 &&
        (inBuilding("Master Chef's Kitchen") ||
          (x < TUTORIAL_ANCHORS.survivalGate.x &&
            x >= TUTORIAL_ANCHORS.chefSouthDoor.x &&
            z >= TUTORIAL_ANCHORS.chefRange.z - 2 &&
            z <= TUTORIAL_ANCHORS.chefEntryDoor.z + 4))
      ) {
        advanceStep(world, player, 8, 'Talk to the Master Chef inside the kitchen.');
      } else if (
        step === 10 &&
        f.runOrEmoteDone &&
        (inBuilding("Quest Guide's House") ||
          (x < TUTORIAL_ANCHORS.chefSouthDoor.x &&
            z >= TUTORIAL_ANCHORS.questGuide.z - 6 &&
            z <= TUTORIAL_ANCHORS.chefSouthDoor.z + 4))
      ) {
        advanceStep(world, player, 11, 'Talk to the Quest Guide inside his house.');
      } else if (
        step === 12 &&
        x >= 824 &&
        x <= 892 &&
        z >= 12 &&
        z <= 56
      ) {
        advanceStep(world, player, 13, 'Talk to the Mining Instructor.');
      } else if (
        step === 20 &&
        f.rangedRatKilled &&
        (inBuilding('Tutorial Island Bank') ||
          inBuilding('Tutorial Bank') ||
          (Math.abs(x - TUTORIAL_ANCHORS.cavernExitArrival.x) <= 6 &&
            Math.abs(z - TUTORIAL_ANCHORS.cavernExitArrival.z) <= 6))
      ) {
        advanceStep(
          world,
          player,
          21,
          'Welcome to the Tutorial Island Bank! Click a Bank Booth to inspect your bank.'
        );
      } else if (
        step === 22 &&
        (inBuilding('Tutorial Chapel') ||
          (x >= TUTORIAL_ANCHORS.chapelExitDoor.x &&
            x <= TUTORIAL_ANCHORS.brotherBrace.x + 6 &&
            z >= TUTORIAL_ANCHORS.chapelEntryDoor.z &&
            z <= TUTORIAL_ANCHORS.brotherBrace.z + 5))
      ) {
        advanceStep(world, player, 23, 'Talk to Brother Brace inside the Chapel.');
      }
      break;
    }
  }
}

/**
 * Builds interactive dialogue trees for all 9 Tutorial Island instructors.
 * Returns null for non-tutorial NPCs so quest/generic dialogues can handle them.
 */
export function buildTutorialNpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): ActiveDialogueStep | null {
  const step = player.tutorialStep;
  const f = player.tutorialFlags;
  const base = {
    npcId: npc.id,
    npcName: npc.archetype.name,
    npcModelId: npc.archetype.modelId,
  };

  switch (npc.typeId) {
    // ------------------------------------------------------------------------
    // STAGE 1: GIELINOR GUIDE
    // ------------------------------------------------------------------------
    case 'gielinor_guide': {
      const openSkipConfirm = (onCancel: () => void) => {
        world.sendDialogue(player, {
          ...base,
          lines: [
            'Are you sure you want to skip Tutorial Island?',
            'You will receive the standard starter kit and be teleported straight to Lumbridge Courtyard.',
          ],
          options: [
            { id: 'confirm_skip', label: 'Yes, send me straight to Lumbridge!' },
            { id: 'cancel_skip', label: 'No, I want to play Tutorial Island.' },
          ],
          onOption: (confirmId) => {
            if (confirmId === 'confirm_skip') {
              skipTutorialToLumbridge(world, player);
            } else {
              onCancel();
            }
          },
        });
      };

      if (step <= 1) {
        return {
          ...base,
          lines: [
            'Greetings! I see you are a new arrival to the world of Gielinor.',
            'My job is to welcome all new visitors. Would you like to learn the ropes on Tutorial Island?',
          ],
          options: [
            { id: 'begin_tutorial', label: "Let's begin the tutorial!" },
            {
              id: 'veteran_skip',
              label: 'Skip Tutorial Island (go straight to Lumbridge)',
            },
          ],
          onOption: (optId) => {
            if (optId === 'begin_tutorial') {
              advanceStep(world, player, 2);
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Wonderful! First, let us take a look at your Settings menu.',
                  'Click on the flashing wrench icon in your interface, then speak to me again.',
                ],
              });
            } else if (optId === 'veteran_skip') {
              openSkipConfirm(() => {
                advanceStep(world, player, 2);
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    'Good choice! Click the flashing Settings wrench icon in your interface, then talk to me again.',
                  ],
                });
              });
            }
          },
        };
      }

      if (step === 2) {
        if (!f.settingsOpened) {
          return {
            ...base,
            lines: [
              'Please click the flashing Settings wrench icon in your HUD first, then talk to me again.',
            ],
            options: [
              { id: 'continue', label: 'Okay, I will check Settings.' },
              {
                id: 'veteran_skip',
                label: 'Skip Tutorial Island (go straight to Lumbridge)',
              },
            ],
            onOption: (optId) => {
              if (optId === 'veteran_skip') {
                openSkipConfirm(() => world.sendDialogue(player, null));
              } else {
                world.sendDialogue(player, null);
              }
            },
          };
        }
        f.guideConfirmedSettings = true;
        world.sendTutorialState(player);
        return {
          ...base,
          lines: [
            'Splendid! You can adjust roofs, audio, and display options in Settings anytime.',
            'Now open the east door and head outside to meet the Survival Expert!',
          ],
          options: [
            { id: 'continue', label: 'Thanks, I will head outside!' },
            {
              id: 'veteran_skip',
              label: 'Skip Tutorial Island (go straight to Lumbridge)',
            },
          ],
          onOption: (optId) => {
            if (optId === 'veteran_skip') {
              openSkipConfirm(() => world.sendDialogue(player, null));
            } else {
              world.sendDialogue(player, null);
            }
          },
        };
      }

      return {
        ...base,
        lines: [
          'You have already completed my lesson. Head east through the door to continue your training!',
        ],
        options: [
          { id: 'continue', label: 'Continue Tutorial Island.' },
          {
            id: 'veteran_skip',
            label: 'Skip Tutorial Island (go straight to Lumbridge)',
          },
        ],
        onOption: (optId) => {
          if (optId === 'veteran_skip') {
            openSkipConfirm(() => world.sendDialogue(player, null));
          } else {
            world.sendDialogue(player, null);
          }
        },
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 2: SURVIVAL EXPERT
    // ------------------------------------------------------------------------
    case 'survival_expert': {
      if (step < 3) {
        return {
          ...base,
          lines: ['Finish speaking with the Gielinor Guide before starting survival training!'],
        };
      }
      if (step === 3) {
        return {
          ...base,
          lines: [
            'Hello there, newcomer! My name is Brynna, the Survival Expert.',
            'I am going to teach you how to survive in the wild: chopping trees, lighting fires, fishing, and cooking.',
            'Take this Bronze Axe and Tinderbox!',
          ],
          onContinue: () => {
            ensureItem(world, player, 'bronze_axe', 1);
            ensureItem(world, player, 'tinderbox', 1);
            advanceStep(
              world,
              player,
              4,
              'The Survival Expert hands you a Bronze Axe and a Tinderbox. Chop a Tree and light a Fire!'
            );
          },
        };
      }
      if (step === 4) {
        const replacedAxe = ensureItem(world, player, 'bronze_axe', 1);
        const replacedTinder = ensureItem(world, player, 'tinderbox', 1);
        return {
          ...base,
          lines: [
            replacedAxe || replacedTinder
              ? 'Looks like you misplaced your tools — here is a spare set!'
              : 'First, chop down one of the Trees nearby to get Logs.',
            'Then Use your Tinderbox on the Logs in your Inventory to light a fire!',
          ],
        };
      }
      if (step === 5) {
        if (!f.skillsOpened) {
          return {
            ...base,
            lines: [
              'Well done lighting that fire! Now click the flashing Skills tab to view your stats, then talk to me again.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'As you train skills, your levels rise and unlock stronger gear and resources.',
            'Now take this Small Fishing Net, catch some Raw Shrimps from the pond, and cook them on a fire!',
          ],
          onContinue: () => {
            ensureItem(world, player, 'bronze_axe', 1);
            ensureItem(world, player, 'tinderbox', 1);
            ensureItem(world, player, 'small_fishing_net', 1);
            advanceStep(
              world,
              player,
              6,
              'The Survival Expert hands you a Small Fishing Net. Net Raw Shrimps and cook them on your fire!'
            );
          },
        };
      }
      if (step === 6) {
        ensureItem(world, player, 'bronze_axe', 1);
        ensureItem(world, player, 'tinderbox', 1);
        ensureItem(world, player, 'small_fishing_net', 1);
        return {
          ...base,
          lines: [
            'Click the Fishing Spot at the pond to catch Raw Shrimps, then Use them on a fire to cook them.',
            '(If your fire went out, chop another tree and light a new fire!)',
          ],
        };
      }
      return {
        ...base,
        lines: [
          'You have mastered basic survival! Pass through the wooden gate to the west and visit the Master Chef.',
        ],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 3: MASTER CHEF
    // ------------------------------------------------------------------------
    case 'master_chef': {
      if (step < 7) {
        return {
          ...base,
          lines: ['Finish your lessons with the Survival Expert before entering my kitchen!'],
        };
      }
      if (step === 7 || step === 8) {
        return {
          ...base,
          lines: [
            'Ah! Welcome, welcome! I am the Master Chef.',
            'Cooking over a campfire is fine, but a real Range lets you bake fresh Bread!',
            'Take this Pot of Flour and Bucket of Water. Combine them into Bread Dough, then bake it on my Range.',
          ],
          onContinue: () => {
            if (player.tutorialStep === 7) player.tutorialStep = 8;
            ensureItem(world, player, 'pot_of_flour', 1);
            ensureItem(world, player, 'bucket_of_water', 1);
            advanceStep(
              world,
              player,
              9,
              'The Master Chef gives you a Pot of Flour and a Bucket of Water.'
            );
          },
        };
      }
      if (step === 9) {
        if (countOwnedItem(world, player, 'bread_dough') === 0) {
          ensureItem(world, player, 'pot_of_flour', 1);
          ensureItem(world, player, 'bucket_of_water', 1);
        }
        return {
          ...base,
          lines: [
            'Use your Pot of Flour on your Bucket of Water to make Bread Dough.',
            'Then Use the Bread Dough on my Cooking Range to bake a loaf of Bread!',
          ],
        };
      }
      if (step === 10) {
        return {
          ...base,
          lines: [
            'Magnificent bread! Toggle Run ON (or try the Emotes tab), then leave through the west door to find the Quest Guide.',
          ],
        };
      }
      return {
        ...base,
        lines: ['Enjoy your freshly baked bread, young adventurer!'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 4: QUEST GUIDE
    // ------------------------------------------------------------------------
    case 'quest_guide': {
      if (step < 10) {
        return {
          ...base,
          lines: ['Finish baking bread with the Master Chef before speaking with me!'],
        };
      }
      if (step === 10) {
        f.runOrEmoteDone = true;
        advanceStep(world, player, 11);
      }
      if (player.tutorialStep === 11) {
        if (!f.questsOpened) {
          f.questGuideTalked1 = true;
          world.sendTutorialState(player);
          return {
            ...base,
            lines: [
              'Ah, welcome! I am here to tell you all about Quests.',
              'Click the flashing Quests tab in your interface to view your Quest Journal, then talk to me again.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Your Quest Journal tracks every adventure across Gielinor: Red means not started, Yellow means in progress, and Green means complete!',
            'Now climb down the ladder in the corner of this house to meet the Mining Instructor.',
          ],
          onContinue: () => {
            advanceStep(
              world,
              player,
              12,
              'Climb down the ladder inside the Quest Guide house to enter the cavern.'
            );
          },
        };
      }
      return {
        ...base,
        lines: ['Climb down the ladder to begin your Mining and Smithing training!'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 5: MINING INSTRUCTOR
    // ------------------------------------------------------------------------
    case 'mining_instructor': {
      if (step < 13) {
        return {
          ...base,
          lines: ['Speak with the Quest Guide upstairs first!'],
        };
      }
      if (step === 13) {
        f.miningTalked1 = true;
        world.sendTutorialState(player);
        return {
          ...base,
          lines: [
            'Hi there! You must be new around here — I am Dezzick, the Mining Instructor.',
            'Before you swing a pickaxe, you should learn to tell rocks apart.',
            'Right-click and choose Prospect on both a Tin rock and a Copper rock nearby!',
          ],
        };
      }
      if (step === 14) {
        f.miningTalked2 = true;
        const gavePick = ensureItem(world, player, 'bronze_pickaxe', 1);
        world.sendTutorialState(player);
        return {
          ...base,
          lines: [
            gavePick
              ? 'Good eye! Here, take this Bronze Pickaxe.'
              : 'You already have your Bronze Pickaxe.',
            'Mine 1 Tin Ore and 1 Copper Ore from the rocks in this cavern!',
          ],
        };
      }
      if (step === 15) {
        ensureItem(world, player, 'bronze_pickaxe', 1);
        if (f.bronzeSmelted || countOwnedItem(world, player, 'bronze_bar') > 0) {
          return {
            ...base,
            lines: [
              'A fine Bronze Bar indeed! Now let us turn it into a weapon.',
              'Take this Hammer and use your Bronze Bar on the Anvil to smith a Bronze Dagger!',
            ],
            onContinue: () => {
              ensureItem(world, player, 'hammer', 1);
              ensureItem(world, player, 'bronze_bar', 1);
              advanceStep(
                world,
                player,
                16,
                'The Mining Instructor hands you a Hammer. Smith a Bronze Dagger on the Anvil!'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'Use your Tin Ore and Copper Ore at the Furnace to smelt a Bronze Bar, then talk to me again!',
          ],
        };
      }
      if (step === 16) {
        ensureItem(world, player, 'bronze_pickaxe', 1);
        ensureItem(world, player, 'hammer', 1);
        return {
          ...base,
          lines: [
            'Click the Anvil (or use your Bronze Bar on it) and forge a Bronze Dagger!',
            'Once forged, pass through the eastern gate to meet the Combat Instructor.',
          ],
        };
      }
      return {
        ...base,
        lines: ['Head east through the cavern gate to continue your combat training!'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 6: COMBAT INSTRUCTOR (VANNAKA)
    // ------------------------------------------------------------------------
    case 'combat_instructor': {
      if (step < 17) {
        return {
          ...base,
          lines: ['Finish forging your Bronze Dagger with the Mining Instructor first!'],
        };
      }
      if (step === 17) {
        f.combatTalked1 = true;
        ensureItem(world, player, 'bronze_dagger', 1);
        checkStep17Complete(world, player);
        if (player.tutorialStep === 17) {
          return {
            ...base,
            lines: [
              'Hi! My name is Vannaka, the Combat Instructor.',
              'First, click the flashing Worn Equipment tab and wield your Bronze Dagger!',
            ],
          };
        }
      }
      if (player.tutorialStep === 18) {
        f.combatTalked2 = true;
        ensureItem(world, player, 'bronze_sword', 1);
        ensureItem(world, player, 'wooden_shield', 1);
        checkStep18Complete(world, player);
        return {
          ...base,
          lines: [
            'Good! A dagger is quick, but a sword and shield will keep you alive.',
            'Take this Bronze Sword and Wooden Shield, equip them both, and inspect your Combat Options tab!',
          ],
        };
      }
      if (step === 19) {
        if (!f.meleeRatKilled) {
          ensureItem(world, player, 'bronze_sword', 1);
          ensureItem(world, player, 'wooden_shield', 1);
          return {
            ...base,
            lines: [
              'Open the Rat Cage gate to the south, step inside, and slay a Giant Rat with Melee!',
              'Return to me once you have defeated one.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Well done! Now let us train Ranged combat.',
            'Take this Shortbow and 50 Bronze Arrows. Equip both and shoot a Giant Rat from OUTSIDE the cage fence!',
            'Once you slay one with Ranged, climb the ladder in the south-east corner to return to the surface.',
          ],
          onContinue: () => {
            ensureItem(world, player, 'shortbow', 1);
            ensureItem(world, player, 'bronze_arrow', 50);
            advanceStep(
              world,
              player,
              20,
              'Vannaka hands you a Shortbow and 50 Bronze Arrows. Shoot a Giant Rat from outside the fence!'
            );
          },
        };
      }
      if (step === 20) {
        ensureItem(world, player, 'shortbow', 1);
        ensureItem(world, player, 'bronze_arrow', 50);
        if (f.rangedRatKilled) {
          return {
            ...base,
            lines: [
              'Sharp shooting! Climb the exit ladder in the south-east corner of the cavern to reach the Bank.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Equip your Shortbow and Bronze Arrows and defeat a Giant Rat from outside the cage fence!',
          ],
        };
      }
      return {
        ...base,
        lines: ['You have graduated from combat training — climb the exit ladder to move on!'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 7: ACCOUNT GUIDE
    // ------------------------------------------------------------------------
    case 'account_guide': {
      if (step < 21) {
        return {
          ...base,
          lines: ['Finish your cavern training before visiting the Bank office!'],
        };
      }
      if (step === 21) {
        if (!f.bankOpened) {
          return {
            ...base,
            lines: [
              'Before we talk, please click a Bank Booth in the next room to inspect your 400-slot Bank!',
            ],
          };
        }
        f.bankClosed = true;
        return {
          ...base,
          lines: [
            'Hello! I am the Account Guide. Your Bank safely stores up to 400 stacks of items and is accessible across every bank in Gielinor.',
            'Remember: never share your password with anyone. Exit through the south door to visit Brother Brace at the Chapel!',
          ],
          onContinue: () => {
            advanceStep(
              world,
              player,
              22,
              'Exit the Bank building south and walk to Brother Brace in the Chapel.'
            );
          },
        };
      }
      return {
        ...base,
        lines: ['Exit the south door and head over to Brother Brace in the Chapel!'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 8: BROTHER BRACE
    // ------------------------------------------------------------------------
    case 'brother_brace': {
      if (step < 22) {
        return {
          ...base,
          lines: ['Speak with the Account Guide at the Bank before visiting the Chapel.'],
        };
      }
      if (step === 22) {
        player.tutorialStep = 23;
        world.sendTutorialState(player);
      }
      if (player.tutorialStep === 23) {
        if (!f.prayerOpened) {
          f.braceTalked1 = true;
          world.sendTutorialState(player);
          return {
            ...base,
            lines: [
              'Blessings upon you, traveller. I am Brother Brace.',
              'Prayer grants mighty combat buffs and protection against foes. Click the flashing Prayer tab, then speak to me again.',
            ],
          };
        }
        if (!f.friendsOpened) {
          f.braceTalked2 = true;
          world.sendTutorialState(player);
          return {
            ...base,
            lines: [
              'Bury bones from fallen foes to train Prayer, and pray at any Church Altar to recharge your points.',
              'Now click the flashing Friends List tab so you can keep in touch with fellow adventurers, then talk to me once more.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'A friend in need is a friend indeed! Add allies to your Friends List or mute pests with your Ignore List.',
            'Your final instructor awaits to the south-east — exit through the west chapel door and follow the coastal path to meet the Magic Instructor!',
          ],
          onContinue: () => {
            advanceStep(
              world,
              player,
              24,
              'Exit the west chapel door and follow the path south-east to meet the Magic Instructor!'
            );
          },
        };
      }
      return {
        ...base,
        lines: ['Go in peace! The Magic Instructor awaits along the south-east coastal path.'],
      };
    }

    // ------------------------------------------------------------------------
    // STAGE 9: MAGIC INSTRUCTOR
    // ------------------------------------------------------------------------
    case 'magic_instructor': {
      if (step < 24) {
        return {
          ...base,
          lines: ['Finish speaking with Brother Brace at the Chapel first!'],
        };
      }
      if (step === 24) {
        if (!f.magicOpened) {
          f.magicTalked1 = true;
          world.sendTutorialState(player);
          return {
            ...base,
            lines: [
              'Good day, newcomer! I am Terrova, the Magic Instructor — your final stop on Tutorial Island.',
              'Click the flashing Magic Spellbook tab in your interface, then speak to me again.',
            ],
          };
        }
        if (!f.windStrikeCast) {
          f.magicRunesGiven = true;
          ensureItem(world, player, 'air_rune', 5);
          ensureItem(world, player, 'mind_rune', 5);
          world.sendTutorialState(player);
          return {
            ...base,
            lines: [
              'Here are 5 Air Runes and 5 Mind Runes to get you started!',
              'Select Wind Strike from your Spellbook and cast it on one of the Chickens across the pen fence, then speak to me again.',
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Magnificent! You have completed every lesson on Tutorial Island.',
            'Are you ready for me to teleport you to Lumbridge on the mainland of Gielinor?',
          ],
          options: [
            { id: 'graduate_yes', label: 'Yes, send me to the mainland!' },
            { id: 'graduate_no', label: 'Not just yet, let me look around.' },
          ],
          onOption: (optId) => {
            if (optId === 'graduate_yes') {
              world.sendDialogue(player, null);
              completeTutorial(world, player, false);
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Take your time! Talk to me whenever you are ready to leave for Lumbridge.'],
              });
            }
          },
        };
      }
      return {
        ...base,
        lines: ['Farewell, adventurer!'],
      };
    }

    default:
      return null;
  }
}
