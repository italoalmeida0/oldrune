// Authentic Beginner Treasure Trails (Clue Scrolls, Spade Digging & Reward Caskets)
// Plus Bonus Beginner Clue & 5-Altar Runecrafting Talisman Drop Tables for F2P Mobs.

import { getItem } from '../../shared/items.js';
import { F2P_AUTHENTIC_BEGINNER_CLUE_REWARDS } from '../../shared/items_f2p_expansion.js';
import { BEGINNER_CLUE_STEPS } from '../../shared/quests.js';
import { LUMBRIDGE_ANCHORS } from '../../shared/regions/lumbridge.js';
import { DRAYNOR_ANCHORS } from '../../shared/regions/draynor.js';
import { FALADOR_ANCHORS } from '../../shared/regions/falador.js';
import { VARROCK_ANCHORS } from '../../shared/regions/varrock.js';
import { ASGARNIA_SOUTH_ANCHORS } from '../../shared/regions/asgarnia_south.js';
import { BARBARIAN_EDGEVILLE_ANCHORS } from '../../shared/regions/barbarian_edgeville.js';
import {
  INVENTORY_SIZE,
  getWildernessLevel,
  type ClueScrollStep,
} from '../../shared/types.js';
import type { ServerNpc, ServerPlayer, WorldHost } from '../types.js';
import { isValidSlot } from './security.js';
import { handleExpansionSpadeDig } from './quests_f2p_expansion.js';
import { handleBonusSpadeDig } from './bonus_expansion.js';

function randInt(min: number, max: number): number {
  if (max <= min) return min;
  return min + Math.floor(Math.random() * (max - min + 1));
}

// 1:1.02 Hand-Authored Continent Coordinate Overrides for all 8 Beginner Clue Dig Spots
const CLUE_ANCHOR_OVERRIDES: Record<
  string,
  { targetX: number; targetZ: number; targetPlane: 0 | 1 | 2; radius: number }
> = {
  clue_lumbridge_mill: {
    targetX: LUMBRIDGE_ANCHORS.millLaneMill.x,
    targetZ: LUMBRIDGE_ANCHORS.millLaneMill.z,
    targetPlane: LUMBRIDGE_ANCHORS.millLaneMill.plane,
    radius: 8,
  },
  clue_draynor_willows: {
    targetX: DRAYNOR_ANCHORS.draynorMarket.x - 1,
    targetZ: DRAYNOR_ANCHORS.draynorMarket.z + 14, // Draynor south shore willow grove (309, 804)
    targetPlane: 0,
    radius: 10,
  },
  clue_falador_park: {
    targetX: FALADOR_ANCHORS.faladorParkCenter.x,
    targetZ: FALADOR_ANCHORS.faladorParkCenter.z,
    targetPlane: FALADOR_ANCHORS.faladorParkCenter.plane,
    radius: 8,
  },
  clue_varrock_fountain: {
    targetX: VARROCK_ANCHORS.varrockSquare.x,
    targetZ: VARROCK_ANCHORS.varrockSquare.z,
    targetPlane: VARROCK_ANCHORS.varrockSquare.plane,
    radius: 8,
  },
  clue_rimmington_mine: {
    targetX: ASGARNIA_SOUTH_ANCHORS.rimmingtonMine.x,
    targetZ: ASGARNIA_SOUTH_ANCHORS.rimmingtonMine.z,
    targetPlane: ASGARNIA_SOUTH_ANCHORS.rimmingtonMine.plane,
    radius: 8,
  },
  clue_al_kharid_oasis: {
    targetX: 538, // Al Kharid Desert Oasis watering hole (`shared/regions/al_kharid.ts`)
    targetZ: 790,
    targetPlane: 0,
    radius: 10,
  },
  clue_ice_mountain: {
    targetX: BARBARIAN_EDGEVILLE_ANCHORS.iceMountainOracle.x,
    targetZ: BARBARIAN_EDGEVILLE_ANCHORS.iceMountainOracle.z,
    targetPlane: BARBARIAN_EDGEVILLE_ANCHORS.iceMountainOracle.plane,
    radius: 8,
  },
  clue_karamja_bananas: {
    targetX: 128, // Musa Point Banana Plantation (`shared/regions/karamja_crandor_corsair.ts`)
    targetZ: 880,
    targetPlane: 0,
    radius: 10,
  },
};

const RESOLVED_BEGINNER_CLUE_STEPS: readonly ClueScrollStep[] = BEGINNER_CLUE_STEPS.map((s) => {
  const ov = CLUE_ANCHOR_OVERRIDES[s.id];
  return ov ? { ...s, ...ov } : s;
});

const CLUE_STEPS_BY_ID = new Map<string, ClueScrollStep>(
  RESOLVED_BEGINNER_CLUE_STEPS.map((s) => [s.id, s])
);

function getStepById(stepId: string | null): ClueScrollStep | undefined {
  if (!stepId) return undefined;
  return CLUE_STEPS_BY_ID.get(stepId);
}

/**
 * Ensures the player has a valid Beginner Clue step assigned in `player.clueStepId`
 * (persisted automatically in SQLite `player_state` by server-core).
 */
export function ensureBeginnerClueStep(player: ServerPlayer): ClueScrollStep {
  const existing = getStepById(player.clueStepId);
  if (existing) return existing;

  const picked =
    RESOLVED_BEGINNER_CLUE_STEPS[
      Math.floor(Math.random() * RESOLVED_BEGINNER_CLUE_STEPS.length)
    ];
  player.clueStepId = picked.id;
  player.dirty = true;
  return picked;
}

function ownsClueAnywhere(world: WorldHost, player: ServerPlayer): boolean {
  if (world.countItem(player, 'clue_scroll_beginner', { includeNoted: true }) > 0) {
    return true;
  }
  for (const b of player.bank.items) {
    if (b.itemId === 'clue_scroll_beginner' && b.qty > 0) return true;
  }
  return false;
}

function getCompassHint(fromX: number, fromZ: number, toX: number, toZ: number): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const ns = Math.abs(dz) < 8 ? '' : dz < 0 ? 'north' : 'south';
  const ew = Math.abs(dx) < 8 ? '' : dx > 0 ? 'east' : 'west';
  if (ns && ew) return `${ns}-${ew}`;
  return ns || ew || 'very close by';
}

/**
 * Handles reading a Beginner Clue Scroll (`inv_use` action `'Search'`).
 */
export function handleReadClueScroll(
  world: WorldHost,
  player: ServerPlayer,
  slot: number
): boolean {
  if (player.activeTradeId || !isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted || stack.itemId !== 'clue_scroll_beginner') {
    return false;
  }

  const step = ensureBeginnerClueStep(player);
  const stepIndex = Math.max(
    0,
    BEGINNER_CLUE_STEPS.findIndex((s) => s.id === step.id)
  );
  world.savePlayerDirty(player, false);

  world.addChat(player, `[Clue Scroll (Beginner)] ${step.hint}`, 'game');
  world.sendJson(player, {
    t: 'clue_scroll_open',
    title: 'Clue Scroll (Beginner)',
    hint: step.hint,
    stepIndex: stepIndex + 1,
    totalSteps: BEGINNER_CLUE_STEPS.length,
  });
  world.sendDialogue(player, {
    npcName: 'Clue Scroll (Beginner)',
    lines: [
      step.hint,
      '(Travel to the location and click your Spade to dig for buried treasure!)',
    ],
  });
  return true;
}

/**
 * Handles digging with a Spade (`inv_use` action `'Search'`).
 * Unearths a `reward_casket_beginner` when digging within `step.radius` of the assigned step!
 */
export function handleDigSpade(
  world: WorldHost,
  player: ServerPlayer,
  slot: number
): boolean {
  if (player.activeTradeId || !isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted || stack.itemId !== 'spade') {
    return false;
  }
  if (player.dead || world.tick < player.stunUntilTick) return true;
  if (player.actionDelay > 0) return true;

  player.actionDelay = 2;
  world.clearPlayerActions(player, false);
  world.playPlayerAnim(player, 'dig_spade', 2);
  world.sendSfx(player, 'bury_bones', player.x, player.z);

  // Check Pirate's Treasure & X Marks the Spot quest digs, then Falador Park Mole Hill dig!
  if (handleExpansionSpadeDig(world, player)) {
    return true;
  }
  if (handleBonusSpadeDig(world, player)) {
    return true;
  }

  const hasClue =
    world.countItem(player, 'clue_scroll_beginner', { includeNoted: false }) > 0;
  if (!hasClue) {
    world.addChat(player, 'Nothing interesting happens.', 'game');
    return true;
  }

  const step = ensureBeginnerClueStep(player);
  const dist = Math.max(
    Math.abs(player.x - step.targetX),
    Math.abs(player.z - step.targetZ)
  );
  const effectiveRadius = Math.max(3, step.radius);

  if (player.plane === step.targetPlane && dist <= effectiveRadius) {
    world.removeItem(player, 'clue_scroll_beginner', 1, { noted: false });
    player.clueStepId = null;
    player.clueStepsDone = (player.clueStepsDone ?? 0) + 1;
    world.giveItem(player, 'reward_casket_beginner', 1, { dropIfFull: true });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(
      player,
      `You unearth a gilded Reward casket (beginner)! (Beginner Treasure Trails completed: ${player.clueStepsDone})`,
      'milestone'
    );
    player.dirty = true;
    world.savePlayerDirty(player, true);
    return true;
  }

  if (player.plane !== step.targetPlane) {
    world.addChat(
      player,
      'You dig a hole, but find nothing. Your clue points to a different floor or surface area.',
      'game'
    );
    return true;
  }

  const dir = getCompassHint(player.x, player.z, step.targetX, step.targetZ);
  world.addChat(
    player,
    `You dig a hole... Nothing here. Your clue scroll tugs toward the ${dir}!`,
    'game'
  );
  return true;
}

/**
 * Handles opening a Reward Casket (Beginner) (`inv_use` action `'Search'`).
 * Awards 2-3 weighted items from `BEGINNER_CLUE_REWARDS` (Trimmed (t)/(g), God Armour, Coins, etc.).
 */
export function handleOpenRewardCasket(
  world: WorldHost,
  player: ServerPlayer,
  slot: number
): boolean {
  if (player.activeTradeId || !isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted || stack.itemId !== 'reward_casket_beginner') {
    return false;
  }
  if (player.dead) return true;

  world.removeItem(player, 'reward_casket_beginner', 1, {
    slot,
    noted: false,
  });

  const rolls = randInt(2, 3);
  const rewardTable = F2P_AUTHENTIC_BEGINNER_CLUE_REWARDS;
  const totalWeight = rewardTable.reduce((s, r) => s + r.weight, 0);
  const pickedUniqueIds = new Set<string>();
  const lootSummary: string[] = [];

  for (let i = 0; i < rolls; i++) {
    let chosen = rewardTable[0];
    for (let attempt = 0; attempt < 6; attempt++) {
      let r = Math.random() * totalWeight;
      for (const entry of rewardTable) {
        r -= entry.weight;
        if (r <= 0) {
          chosen = entry;
          break;
        }
      }
      const def = getItem(chosen.itemId);
      if (def && (def.stackable || !pickedUniqueIds.has(chosen.itemId))) {
        break;
      }
    }

    const def = getItem(chosen.itemId);
    if (!def) continue;
    if (!def.stackable) pickedUniqueIds.add(chosen.itemId);

    const qty = randInt(chosen.minQty, chosen.maxQty);
    const shouldNote = !def.stackable && qty > 1 && def.noteable !== false;
    world.giveItem(player, chosen.itemId, qty, { noted: shouldNote, dropIfFull: true });
    lootSummary.push(
      qty > 1 ? `${qty.toLocaleString()} x ${def.name}` : def.name
    );
  }

  world.recalcWeight(player);
  world.sendInventory(player);
  world.playPlayerAnim(player, 'open_interact', 2);
  world.sendSfx(player, 'quest_complete', player.x, player.z);
  world.addChat(
    player,
    `You open the Reward casket (beginner) and find: ${lootSummary.join(', ')}!`,
    'milestone'
  );
  player.dirty = true;
  world.savePlayerDirty(player, true);
  return true;
}

// ============================================================================
// BONUS CLUE SCROLL & RUNECRAFTING TALISMAN DROPS ON MONSTER DEATH
// ============================================================================

const CLUE_BOSS_TYPES = new Set([
  'obor',
  'bryophyta',
  'elvarg_dragon',
  'red_dragon',
  'greater_demon',
  'lesser_demon',
]);

const CLUE_STANDARD_TYPES = new Set([
  'goblin',
  'goblin_lvl5',
  'man',
  'woman',
  'farmer',
  'guard',
  'white_knight',
  'cow',
  'chicken',
  'skeleton',
  'zombie',
  'hill_giant',
  'moss_giant',
  'ice_giant',
  'dark_wizard_lvl7',
  'dark_wizard_lvl20',
  'al_kharid_warrior',
  'barbarian',
  'dwarf',
  'scorpion',
  'giant_spider',
  'giant_frog',
  'giant_rat',
  'highwayman',
  'black_knight',
  'pirate',
  'chaos_druid',
  'minotaur',
  'imp',
]);

const TALISMAN_DROP_SOURCES: Record<
  string,
  readonly { itemId: string; chance: number }[]
> = {
  // Water Talisman + Mind Talisman sources
  dark_wizard_lvl7: [
    { itemId: 'water_talisman', chance: 1 / 12 },
    { itemId: 'mind_talisman', chance: 1 / 18 },
  ],
  dark_wizard_lvl20: [{ itemId: 'water_talisman', chance: 1 / 10 }],
  giant_frog: [{ itemId: 'water_talisman', chance: 1 / 12 }],
  ice_giant: [{ itemId: 'water_talisman', chance: 1 / 10 }],
  // Earth Talisman + Mind Talisman sources
  goblin: [
    { itemId: 'earth_talisman', chance: 1 / 16 },
    { itemId: 'mind_talisman', chance: 1 / 20 },
  ],
  goblin_lvl5: [
    { itemId: 'earth_talisman', chance: 1 / 14 },
    { itemId: 'mind_talisman', chance: 1 / 18 },
  ],
  dwarf: [{ itemId: 'earth_talisman', chance: 1 / 12 }],
  man: [{ itemId: 'earth_talisman', chance: 1 / 18 }],
  woman: [{ itemId: 'earth_talisman', chance: 1 / 18 }],
  // Fire Talisman + Mind Talisman sources
  imp: [
    { itemId: 'fire_talisman', chance: 1 / 14 },
    { itemId: 'mind_talisman', chance: 1 / 16 },
  ],
  scorpion: [{ itemId: 'fire_talisman', chance: 1 / 14 }],
  lesser_demon: [{ itemId: 'fire_talisman', chance: 1 / 10 }],
  greater_demon: [{ itemId: 'fire_talisman', chance: 1 / 8 }],
  red_dragon: [{ itemId: 'fire_talisman', chance: 1 / 8 }],
  // Body Talisman sources
  guard: [{ itemId: 'body_talisman', chance: 1 / 14 }],
  barbarian: [{ itemId: 'body_talisman', chance: 1 / 14 }],
  hill_giant: [{ itemId: 'body_talisman', chance: 1 / 12 }],
  moss_giant: [{ itemId: 'body_talisman', chance: 1 / 12 }],
  chaos_druid: [{ itemId: 'body_talisman', chance: 1 / 10 }],
  // Mind Talisman primary dungeon source
  minotaur: [{ itemId: 'mind_talisman', chance: 1 / 16 }],
  // Air Talisman secondary sources
  highwayman: [{ itemId: 'air_talisman', chance: 1 / 16 }],
  skeleton: [{ itemId: 'air_talisman', chance: 1 / 18 }],
};

/**
 * Rolls an authentic bonus Beginner Clue Scroll drop (only when player doesn't already own one),
 * all 6 F2P Runecrafting Talismans (Air/Mind/Water/Earth/Fire/Body), and F2P Boss Keys (Giant/Mossy Key).
 */
export function rollBonusClueAndTalismanDrops(
  world: WorldHost,
  winner: ServerPlayer,
  npc: ServerNpc
): void {
  if (winner.tutorialStep < 25) return;
  const typeId = npc.archetype.typeId;

  // 1. Bonus Beginner Clue Scroll roll (1 clue scroll of tier at a time, authentic OSRS!)
  if (!ownsClueAnywhere(world, winner)) {
    const clueChance = CLUE_BOSS_TYPES.has(typeId)
      ? 1 / 8
      : CLUE_STANDARD_TYPES.has(typeId)
        ? 1 / 28
        : 0;
    if (clueChance > 0 && Math.random() < clueChance) {
      world.addGroundItem('clue_scroll_beginner', 1, npc.plane, npc.x, npc.z, {
        ownerPlayerId: winner.id,
        publicTicks: 100,
        despawnTicks: 200,
      });
      world.addChat(
        winner,
        'You have a funny feeling like you found a Beginner Clue Scroll!',
        'milestone'
      );
    }
  }

  // 2. All 6 Elemental Runecrafting Talismans (Air/Mind/Water/Earth/Fire/Body)
  const talismanEntries = TALISMAN_DROP_SOURCES[typeId];
  if (talismanEntries) {
    for (const entry of talismanEntries) {
      if (getItem(entry.itemId) && Math.random() < entry.chance) {
        world.addGroundItem(entry.itemId, 1, npc.plane, npc.x, npc.z, {
          ownerPlayerId: winner.id,
          publicTicks: 100,
          despawnTicks: 200,
        });
        break;
      }
    }
  }

  // 3. Wilderness-doubled bonus roll for Giant Key (~1/64 total w/ expansion 1/128) & Mossy Key (~1/60 total w/ expansion 1/150)
  const inWildy = getWildernessLevel(npc.x, npc.z, npc.plane) > 0;
  if (inWildy && typeId === 'hill_giant' && getItem('giant_key')) {
    if (Math.random() < 1 / 128) {
      world.addGroundItem('giant_key', 1, npc.plane, npc.x, npc.z, {
        ownerPlayerId: winner.id,
        publicTicks: 100,
        despawnTicks: 200,
      });
      world.addChat(
        winner,
        'A Giant Key drops to the ground! (Unlocks Obor the Hill Giant boss!)',
        'milestone'
      );
    }
  } else if (inWildy && typeId === 'moss_giant' && getItem('mossy_key')) {
    if (Math.random() < 1 / 100) {
      world.addGroundItem('mossy_key', 1, npc.plane, npc.x, npc.z, {
        ownerPlayerId: winner.id,
        publicTicks: 100,
        despawnTicks: 200,
      });
      world.addChat(
        winner,
        'A Mossy Key drops to the ground! (Unlocks Bryophyta the Moss Giant boss!)',
        'milestone'
      );
    }
  }
}
