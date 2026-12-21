// Authentic 100% OSRS F2P Expansion:
// - ALL 10 Missing Classic F2P Quests (+16 QP -> 44 QP Total!):
//   13. Shield of Arrav (1 QP)        14. Prince Ali Rescue (3 QP)
//   15. Black Knights' Fortress (3QP) 16. Witch's Potion (1 QP)
//   17. The Knight's Sword (1 QP)     18. Pirate's Treasure (2 QP)
//   19. Misthalin Mystery (1 QP)      20. The Corsair Curse (2 QP)
//   21. X Marks the Spot (1 QP)       22. Below Ice Mountain (1 QP)
// - Stronghold of Security (All 4 Floors: 16 Security Quiz Q&As, 4 Reward Chests,
//   Fancy/Fighting Boots swap, 4 Emotes, 4-Piece Skull Sceptre Assembly & Teleport)
// - 4 River Lum Canoe Stations + Barfy Bill (Log/Dugout/Stable/Waka -> Lvl 35 Wildy!)
// - Aggie's Dyes (Dialogue Brewing + Secondary Dye Mixing + Cape Dyeing) & Wyson Woad Leaves
// - Lumbridge Combat Tutors (30-min Free Starter Runes/Arrows/Training Gear)
// - Diango's Chronicle (Up to 1,000 Teleport Cards -> Champions' Guild Teleport!)
// - Makeover Salons (Hairdresser, Thessalia's Base Clothes, Makeover Mage)
// - Cooking/Crafting Prep Recipes (Pies, Pizzas, Cakes, Wine, Stew, Soft Clay, Stringing, Barronite Mace)
//
// Strictly additive module: wire exported hooks cleanly from server/systems/quests.ts & server/systems/index.ts.

import {
  BARBARIAN_SPAWN,
  CORSAIR_DOCK,
  INVENTORY_SIZE,
  PORT_SARIM_DOCK,
  getWildernessLevel,
  type Plane,
  type PlayerAppearance,
  type WorldObjectDef,
} from '../../shared/types.js';
import { isWalkableTile } from '../../shared/worldMap.js';
import { LUMBRIDGE_ANCHORS } from '../../shared/regions/lumbridge.js';
import { DRAYNOR_ANCHORS } from '../../shared/regions/draynor.js';
import { FALADOR_ANCHORS } from '../../shared/regions/falador.js';
import { BARBARIAN_EDGEVILLE_ANCHORS } from '../../shared/regions/barbarian_edgeville.js';
import { getItem } from '../../shared/items.js';
import {
  F2P_AMULET_STRING_MAP,
  F2P_EXPANSION_ITEMS_BY_ID,
} from '../../shared/items_f2p_expansion.js';
import { QUESTS_BY_ID, type QuestId } from '../../shared/quests.js';
import { SKILL_META, type SkillId } from '../../shared/skills.js';
import { isPlayerTeleblocked } from './wilderness.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { completeQuest } from './quests.js';
import { openShop } from './shops.js';
import { isValidSlot } from './security.js';

// ============================================================================
// SHARED HELPERS & PERSISTENT BIT-PACKED COUNTERS (stored inside tutorialFlags)
// ============================================================================

function getStage(player: ServerPlayer, questId: QuestId): number {
  return player.quests[questId] ?? 0;
}

function setStage(
  world: WorldHost,
  player: ServerPlayer,
  questId: QuestId,
  stage: number
): void {
  player.quests[questId] = stage;
  player.dirty = true;
  world.sendQuests(player);
  world.savePlayerDirty(player, false);
}

function giveItemSafe(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string,
  qty = 1
): void {
  world.giveItem(player, itemId, qty, { dropIfFull: true });
  world.recalcWeight(player);
  world.sendInventory(player);
}

function ownsAnywhere(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string
): boolean {
  if (world.countItem(player, itemId, { includeNoted: false }) > 0) return true;
  for (const eq of Object.values(player.equipment)) {
    if (eq && eq.itemId === itemId) return true;
  }
  for (const b of player.bank.items) {
    if (b.itemId === itemId && b.qty > 0) return true;
  }
  return false;
}

function getBitCounter(player: ServerPlayer, prefix: string, bits = 10): number {
  let val = 0;
  for (let b = 0; b < bits; b++) {
    if (player.tutorialFlags[`${prefix}_b${b}`]) val |= 1 << b;
  }
  return val;
}

function setBitCounter(
  player: ServerPlayer,
  prefix: string,
  value: number,
  bits = 10
): void {
  const maxVal = (1 << bits) - 1;
  const clamped = Math.max(0, Math.min(maxVal, Math.floor(value)));
  for (let b = 0; b < bits; b++) {
    const key = `${prefix}_b${b}`;
    if ((clamped & (1 << b)) !== 0) {
      player.tutorialFlags[key] = true;
    } else {
      delete player.tutorialFlags[key];
    }
  }
  player.dirty = true;
}

function hasUsableAxe(player: ServerPlayer): boolean {
  const wcLvl = player.skills.woodcutting.boostedLevel;
  const check = (itemId: string | undefined): boolean => {
    if (!itemId) return false;
    const def = getItem(itemId) ?? F2P_EXPANSION_ITEMS_BY_ID[itemId];
    return Boolean(def?.axeTier && wcLvl >= def.axeTier.wcLevel);
  };
  if (check(player.equipment.weapon?.itemId)) return true;
  for (const s of player.inventory) {
    if (s && !s.noted && check(s.itemId)) return true;
  }
  return false;
}

function isWearingBlackKnightDisguise(player: ServerPlayer): boolean {
  return (
    player.equipment.head?.itemId === 'bronze_med_helm' &&
    player.equipment.body?.itemId === 'iron_chainbody'
  );
}

function canTeleportOut(world: WorldHost, player: ServerPlayer): boolean {
  if (player.dead || world.tick < player.stunUntilTick) return false;
  if (player.tutorialStep < 25) {
    world.addChat(player, 'Complete Tutorial Island before teleporting to the mainland!');
    return false;
  }
  if (getWildernessLevel(player.x, player.z, player.plane) > 20) {
    world.addChat(player, 'A mysterious force blocks your teleport above level 20 Wilderness!');
    return false;
  }
  if (world.tick < player.teleblockedUntilTick) {
    world.addChat(player, 'A teleport block has been cast on you!');
    return false;
  }
  return true;
}

// ============================================================================
// 1. STRONGHOLD OF SECURITY (ALL 4 FLOORS, 16 QUIZ Q&As, 4 CHESTS, SCEPTRE)
// ============================================================================

export interface StrongholdQuestion {
  floor: 1 | 2 | 3 | 4;
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
}

export const STRONGHOLD_QUESTIONS: readonly StrongholdQuestion[] = [
  // Floor 1 — Vault of War
  {
    floor: 1,
    question: 'What do I do if a moderator asks me for my account details?',
    options: [
      'Tell them whatever they ask.',
      'Politely refuse — staff will NEVER ask for your password.',
      'Give them only my recovery questions.',
    ],
    correctIndex: 1,
  },
  {
    floor: 1,
    question: 'My friend gave me a link to a site promising free gold. What should I do?',
    options: [
      'Do not visit it and report the phishing attempt.',
      'Log in quickly before the offer expires.',
      'Share the link with my clan first.',
    ],
    correctIndex: 0,
  },
  {
    floor: 1,
    question: 'Who is it safe to share your account password with?',
    options: [
      'Your best friend in real life.',
      'Nobody — never share your password with anyone.',
      'Your clan leader for boss events.',
    ],
    correctIndex: 1,
  },
  {
    floor: 1,
    question: 'What is the safest way to set a Bank PIN?',
    options: [
      'Use 1234 so you never forget it.',
      'Use a unique 4-digit code not tied to your birthday.',
      'Tell a trusted friend your PIN as backup.',
    ],
    correctIndex: 1,
  },
  // Floor 2 — Catacomb of Famine
  {
    floor: 2,
    question: 'A player offers to double your coins if you trade them first. What is this?',
    options: [
      'A classic scam — decline and report them.',
      'A generous community event.',
      'A built-in Grand Exchange feature.',
    ],
    correctIndex: 0,
  },
  {
    floor: 2,
    question: 'What should you always check on the second trade confirmation screen?',
    options: [
      'Nothing, just click Accept fast.',
      'Verify every single item, quantity, and total value carefully.',
      'Only check the other player\'s combat level.',
    ],
    correctIndex: 1,
  },
  {
    floor: 2,
    question: 'Someone says they can trim your Rune armour for free if you drop it. What do you do?',
    options: [
      'Drop it in a quiet corner.',
      'Refuse — players cannot trim armour; it is a lure/scam.',
      'Trade it to them without collateral.',
    ],
    correctIndex: 1,
  },
  {
    floor: 2,
    question: 'What should you do when leaving a public or shared computer?',
    options: [
      'Leave the game logged in to train AFK.',
      'Log out completely and close the browser.',
      'Just minimize the tab.',
    ],
    correctIndex: 1,
  },
  // Floor 3 — Pit of Pestilence
  {
    floor: 3,
    question: 'Why should you enable Two-Factor Authentication on your account?',
    options: [
      'It adds a crucial second layer of protection against hijackers.',
      'It doubles your melee max hit.',
      'It lets you skip quest requirements.',
    ],
    correctIndex: 0,
  },
  {
    floor: 3,
    question: 'Should you use the same password for your game account and your email?',
    options: [
      'Yes, it is easier to type.',
      'No — always use unique, strong passwords for both.',
      'Only if the password has numbers.',
    ],
    correctIndex: 1,
  },
  {
    floor: 3,
    question: 'What happens if you download an unofficial "auto-clicker" or cheat client?',
    options: [
      'It risks keyloggers, malware, and a permanent account ban.',
      'It is completely safe and encouraged.',
      'It protects your items in the Wilderness.',
    ],
    correctIndex: 0,
  },
  {
    floor: 3,
    question: 'Someone asks you to bring your best gear across the Wilderness Ditch for a video. What is this?',
    options: [
      'A fun movie shoot.',
      'A dangerous PvP lure — never bring items you aren\'t willing to lose.',
      'A safe minigame.',
    ],
    correctIndex: 1,
  },
  // Floor 4 — Sepulchre of Death
  {
    floor: 4,
    question: 'If you die skulled in the Wilderness without Protect Item, how many tradeable items do you keep?',
    options: ['3 items.', '4 items.', '0 items — always check Items Kept on Death!'],
    correctIndex: 2,
  },
  {
    floor: 4,
    question: 'What should you do if you suspect your account password has been compromised?',
    options: [
      'Change your password and email password immediately.',
      'Ignore it and keep playing.',
      'Post your password in public chat to test it.',
    ],
    correctIndex: 0,
  },
  {
    floor: 4,
    question: 'Can you reclaim Fancy Boots or Fighting Boots if you lose them?',
    options: [
      'No, they are gone forever.',
      'Yes! Return to the Cradle of Life on Floor 4 to reclaim or swap styles for free.',
      'Only by buying them for 100,000 coins.',
    ],
    correctIndex: 1,
  },
  {
    floor: 4,
    question: 'Is buying or selling in-game accounts or gold for real money allowed?',
    options: [
      'No — Real World Trading violates the rules and leads to scams & bans.',
      'Yes, if both players agree.',
      'Only on weekends.',
    ],
    correctIndex: 0,
  },
];

// Active pending security quiz per player
const activeStrongholdQuiz = new Map<
  number,
  { doorId: number; floor: 1 | 2 | 3 | 4; correctIndex: number; doorX: number; doorZ: number; plane: Plane }
>();

export function openStrongholdQuizDoor(
  world: WorldHost,
  player: ServerPlayer,
  doorObj: WorldObjectDef
): void {
  const tag = doorObj.questTag ?? '';
  const floor: 1 | 2 | 3 | 4 =
    tag.includes('f4') || tag.endsWith('_4')
      ? 4
      : tag.includes('f3') || tag.endsWith('_3')
        ? 3
        : tag.includes('f2') || tag.endsWith('_2')
          ? 2
          : 1;
  const pool = STRONGHOLD_QUESTIONS.filter((q) => q.floor === floor);
  const q = pool[Math.floor(Math.random() * pool.length)] ?? STRONGHOLD_QUESTIONS[0];

  activeStrongholdQuiz.set(player.id, {
    doorId: doorObj.id,
    floor,
    correctIndex: q.correctIndex,
    doorX: doorObj.x,
    doorZ: doorObj.z,
    plane: doorObj.plane,
  });

  world.sendJson(player, {
    t: 'stronghold_quiz_open',
    doorId: doorObj.id,
    floor,
    question: q.question,
    options: [...q.options],
  });
}

export function handleStrongholdAnswer(
  world: WorldHost,
  player: ServerPlayer,
  doorId: number,
  optionIndex: number
): boolean {
  const pending = activeStrongholdQuiz.get(player.id);
  if (!pending || pending.doorId !== doorId) return false;
  activeStrongholdQuiz.delete(player.id);
  world.sendJson(player, { t: 'modal_close' });

  if (optionIndex === pending.correctIndex) {
    // Step cleanly across the security barrier
    const dx = Math.sign(pending.doorX - player.x);
    const dz = Math.sign(pending.doorZ - player.z);
    const destX = pending.doorX + (dx !== 0 ? dx : 0);
    const destZ = pending.doorZ + (dz !== 0 ? dz : 1);
    world.teleportPlayer(player, pending.plane, destX, destZ);
    world.sendSfx(player, 'door_open', destX, destZ);
    world.addChat(player, 'The Gate of Security approves your wisdom and lets you pass!', 'game');
  } else {
    const dmg = 1 + Math.floor(Math.random() * 3);
    player.currentHp = Math.max(1, player.currentHp - dmg);
    player.skills.hitpoints.boostedLevel = player.currentHp;
    world.sendSkills(player);
    world.sendSfx(player, 'hit', player.x, player.z);
    world.addChat(
      player,
      'Incorrect! The security barrier jolts you — think carefully about account safety!',
      'alert'
    );
  }
  return true;
}

export function handleStrongholdRewardChest(
  world: WorldHost,
  player: ServerPlayer,
  floor: 1 | 2 | 3 | 4
): void {
  if (floor === 1) {
    if (player.tutorialFlags.stronghold_f1) {
      world.addChat(player, 'You have already claimed the Gift of Peace (2,000 coins & Flap emote).');
      return;
    }
    player.tutorialFlags.stronghold_f1 = true;
    player.tutorialFlags.emote_flap = true;
    giveItemSafe(world, player, 'coins', 2000);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(
      player,
      'You open the Gift of Peace and claim 2,000 coins + unlocked the Flap emote & Floor 1 shortcut portal!',
      'milestone'
    );
    world.savePlayerDirty(player, true);
    return;
  }

  if (floor === 2) {
    if (player.tutorialFlags.stronghold_f2) {
      world.addChat(player, 'You have already claimed the Grain of Plenty (3,000 coins & Slap Head emote).');
      return;
    }
    player.tutorialFlags.stronghold_f2 = true;
    player.tutorialFlags.emote_slap_head = true;
    giveItemSafe(world, player, 'coins', 3000);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(
      player,
      'You search the Grain of Plenty and claim 3,000 coins + unlocked the Slap Head emote & Floor 2 portal!',
      'milestone'
    );
    world.savePlayerDirty(player, true);
    return;
  }

  if (floor === 3) {
    // Box of Health always restores HP & Prayer + one-time 5,000 gp + Idea emote!
    player.currentHp = player.skills.hitpoints.level;
    player.skills.hitpoints.boostedLevel = player.currentHp;
    player.currentPrayer = player.skills.prayer.level;
    player.skills.prayer.boostedLevel = player.currentPrayer;
    world.sendSkills(player);
    world.sendPrayers(player);
    world.playPlayerAnim(player, 'open_interact', 2);

    if (player.tutorialFlags.stronghold_f3) {
      world.addChat(player, 'The Box of Health restores your Hitpoints and Prayer points!');
      return;
    }
    player.tutorialFlags.stronghold_f3 = true;
    player.tutorialFlags.emote_idea = true;
    giveItemSafe(world, player, 'coins', 5000);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(
      player,
      'You open the Box of Health: 5,000 coins, full HP/Prayer restore, Idea emote & Floor 3 portal unlocked!',
      'milestone'
    );
    world.savePlayerDirty(player, true);
    return;
  }

  // Floor 4 — Cradle of Life: Fancy Boots OR Fighting Boots + Stomp emote (free swap anytime!)
  world.playPlayerAnim(player, 'open_interact', 2);
  if (!player.tutorialFlags.stronghold_f4) {
    player.tutorialFlags.stronghold_f4 = true;
    player.tutorialFlags.emote_stomp = true;
    world.addChat(player, 'You unlocked the Stomp emote at the Cradle of Life!', 'milestone');
  }
  const hasFancy = ownsAnywhere(world, player, 'fancy_boots');
  const hasFighting = ownsAnywhere(world, player, 'fighting_boots');

  world.sendDialogue(player, {
    npcName: 'Cradle of Life',
    lines: [
      'As your hand touches the ancient cradle, two pairs of legendary boots shimmer before you.',
      'Both pairs share identical defence stats — choose your style (you can return to swap anytime!):',
    ],
    options: [
      { id: 'fancy', label: hasFancy ? 'Keep my Fancy Boots' : 'Take the colourful Fancy Boots!' },
      { id: 'fighting', label: hasFighting ? 'Keep my Fighting Boots' : 'Take the spiked Fighting Boots!' },
      { id: 'cancel', label: 'Decide later.' },
    ],
    onOption: (optId) => {
      world.sendDialogue(player, null);
      if (optId === 'fancy') {
        if (world.countItem(player, 'fighting_boots') > 0) {
          world.removeItem(player, 'fighting_boots', 1);
        }
        if (!ownsAnywhere(world, player, 'fancy_boots')) {
          giveItemSafe(world, player, 'fancy_boots', 1);
          world.sendSfx(player, 'quest_complete', player.x, player.z);
          world.addChat(player, 'You claim a pair of dazzling Fancy boots from the Cradle of Life!', 'milestone');
        }
      } else if (optId === 'fighting') {
        if (world.countItem(player, 'fancy_boots') > 0) {
          world.removeItem(player, 'fancy_boots', 1);
        }
        if (!ownsAnywhere(world, player, 'fighting_boots')) {
          giveItemSafe(world, player, 'fighting_boots', 1);
          world.sendSfx(player, 'quest_complete', player.x, player.z);
          world.addChat(player, 'You claim a pair of fierce Fighting boots from the Cradle of Life!', 'milestone');
        }
      }
      world.savePlayerDirty(player, true);
    },
  });
}

// ============================================================================
// 2. RIVER LUM CANOE SYSTEM (4 STATIONS + LVL 35 WILDERNESS POND)
// ============================================================================

export interface CanoeStationDef {
  id: 'lumbridge' | 'champions_guild' | 'barbarian_village' | 'edgeville' | 'wilderness_pond';
  name: string;
  index: number;
  dest: { plane: Plane; x: number; z: number };
  wildernessOnly?: boolean;
}

export const CANOE_STATIONS: Record<string, CanoeStationDef> = {
  lumbridge: { id: 'lumbridge', name: 'Lumbridge', index: 0, dest: { ...LUMBRIDGE_ANCHORS.canoeLumbridge } },
  champions_guild: { id: 'champions_guild', name: "Champions' Guild", index: 1, dest: { ...LUMBRIDGE_ANCHORS.canoeChampionsGuild } },
  barbarian_village: { id: 'barbarian_village', name: 'Barbarian Village', index: 2, dest: { ...BARBARIAN_EDGEVILLE_ANCHORS.barbarianCanoe } },
  edgeville: { id: 'edgeville', name: 'Edgeville', index: 3, dest: { ...BARBARIAN_EDGEVILLE_ANCHORS.edgevilleCanoe } },
  wilderness_pond: { id: 'wilderness_pond', name: 'Wilderness Pond (Lvl 35)', index: 4, dest: { plane: 0, x: 345, z: 190 }, wildernessOnly: true },
};

const CANOE_TIERS: Record<'log' | 'dugout' | 'stable' | 'waka', { reqWc: number; xp: number; maxDist: number; allowWildy: boolean; label: string }> = {
  log: { reqWc: 12, xp: 30, maxDist: 1, allowWildy: false, label: 'Log canoe' },
  dugout: { reqWc: 27, xp: 60, maxDist: 2, allowWildy: false, label: 'Dugout canoe' },
  stable: { reqWc: 42, xp: 90, maxDist: 3, allowWildy: false, label: 'Stable dugout' },
  waka: { reqWc: 57, xp: 150, maxDist: 99, allowWildy: true, label: 'Waka canoe' },
};

export function openCanoeInterface(
  world: WorldHost,
  player: ServerPlayer,
  stationId: string
): void {
  if (!hasUsableAxe(player)) {
    world.addChat(player, 'You need a Woodcutting axe that you can use to shape a canoe.');
    return;
  }
  const wcLvl = player.skills.woodcutting.boostedLevel;
  if (wcLvl < 12) {
    world.addChat(player, 'You need at least level 12 Woodcutting to build a Log canoe.');
    return;
  }
  const normalized = CANOE_STATIONS[stationId] ? stationId : 'lumbridge';
  world.sendJson(player, {
    t: 'canoe_open',
    stationId: normalized,
    woodcuttingLevel: wcLvl,
  });
}

export function handleCanoeTravel(
  world: WorldHost,
  player: ServerPlayer,
  stationId: string,
  tier: 'log' | 'dugout' | 'stable' | 'waka',
  destId: string
): boolean {
  if (player.dead || player.activeTradeId || player.tutorialStep < 25) return true;
  if (!canTeleportOut(world, player)) return true;
  const origin = CANOE_STATIONS[stationId];
  const dest = CANOE_STATIONS[destId];
  const tierDef = CANOE_TIERS[tier];
  if (!origin || !dest || !tierDef) return false;
  if (origin.id === dest.id) {
    world.addChat(player, 'You are already at that canoe station!');
    return true;
  }
  const nearOrigin =
    player.plane === origin.dest.plane &&
    Math.max(Math.abs(player.x - origin.dest.x), Math.abs(player.z - origin.dest.z)) <= 12;
  const nearStationObj = world.map.objects.some(
    (o) =>
      o.plane === player.plane &&
      o.modelId === 'canoe_station' &&
      Math.max(Math.abs(player.x - o.x), Math.abs(player.z - o.z)) <= 8
  );
  if (!nearOrigin && !nearStationObj) {
    world.sendJson(player, { t: 'modal_close' });
    world.addChat(player, 'You must be standing next to a River Lum canoe station to launch a canoe.');
    return true;
  }
  if (!hasUsableAxe(player)) {
    world.addChat(player, 'You need an axe to shape a canoe.');
    return true;
  }
  const wcLvl = player.skills.woodcutting.boostedLevel;
  if (wcLvl < tierDef.reqWc) {
    world.addChat(player, `You need level ${tierDef.reqWc} Woodcutting to make a ${tierDef.label}.`);
    return true;
  }
  if (dest.wildernessOnly && !tierDef.allowWildy) {
    world.addChat(player, 'Only a Waka canoe (57 Woodcutting) can navigate into the Level 35 Wilderness!');
    return true;
  }
  const stationDist = Math.abs(dest.index - origin.index);
  if (stationDist > tierDef.maxDist) {
    world.addChat(player, `A ${tierDef.label} can only travel up to ${tierDef.maxDist} station(s) along the River Lum.`);
    return true;
  }

  let landX = dest.dest.x;
  let landZ = dest.dest.z;
  if (!isWalkableTile(world.map, dest.dest.plane, landX, landZ)) {
    outer: for (let r = 1; r <= 6; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (isWalkableTile(world.map, dest.dest.plane, dest.dest.x + dx, dest.dest.z + dz)) {
            landX = dest.dest.x + dx;
            landZ = dest.dest.z + dz;
            break outer;
          }
        }
      }
    }
  }

  world.sendJson(player, { t: 'modal_close' });
  world.playPlayerAnim(player, 'woodcut', 2);
  world.grantXp(player, 'woodcutting', tierDef.xp);
  world.teleportPlayer(player, dest.dest.plane, landX, landZ);
  world.sendSfx(player, 'water_fill', landX, landZ);
  world.addChat(
    player,
    `You carve a ${tierDef.label} (+${tierDef.xp} Woodcutting XP) and paddle along the River Lum to ${dest.name}!`,
    dest.wildernessOnly ? 'alert' : 'game'
  );
  world.savePlayerDirty(player);
  return true;
}

// ============================================================================
// 3. DIANGO'S CHRONICLE, SKULL SCEPTRE & ANTIQUE XP LAMP
// ============================================================================

export function getChronicleCharges(player: ServerPlayer): number {
  return getBitCounter(player, 'chronicle_chg', 10);
}

export function setChronicleCharges(player: ServerPlayer, charges: number): void {
  setBitCounter(player, 'chronicle_chg', Math.max(0, Math.min(1000, charges)), 10);
}

export function getSkullSceptreCharges(player: ServerPlayer): number {
  const c = getBitCounter(player, 'sceptre_chg', 5);
  return c === 0 && !player.tutorialFlags.sceptre_init ? 5 : c;
}

export function setSkullSceptreCharges(player: ServerPlayer, charges: number): void {
  player.tutorialFlags.sceptre_init = true;
  setBitCounter(player, 'sceptre_chg', Math.max(0, Math.min(25, charges)), 5);
}

export function useChronicleTeleport(world: WorldHost, player: ServerPlayer): boolean {
  if (!canTeleportOut(world, player)) return true;
  const charges = getChronicleCharges(player);
  if (charges <= 0) {
    world.addChat(player, 'Your Chronicle is out of charges! Use Teleport cards (from Diango in Draynor) on it.');
    return true;
  }
  setChronicleCharges(player, charges - 1);
  const destX = LUMBRIDGE_ANCHORS.championsGuild.x;
  const destZ = LUMBRIDGE_ANCHORS.championsGuild.z;
  world.clearPlayerActions(player, false);
  world.playPlayerAnim(player, 'teleport_cast', 3);
  world.teleportPlayer(player, 0, destX, destZ);
  world.sendSfx(player, 'teleport', destX, destZ);
  world.addChat(
    player,
    `You open the Chronicle and teleport south of the Champions' Guild! (${charges - 1} charges left)`
  );
  world.savePlayerDirty(player);
  return true;
}

export function useSkullSceptreTeleport(
  world: WorldHost,
  player: ServerPlayer,
  itemId: 'skull_sceptre' | 'skull_sceptre_i',
  invSlot?: number
): boolean {
  if (!canTeleportOut(world, player)) return true;
  const charges = getSkullSceptreCharges(player);
  if (charges <= 0) {
    world.addChat(player, 'Your Skull sceptre has no charges left! Recharge it with any sceptre piece from Stronghold monsters.');
    return true;
  }
  const next = charges - 1;
  setSkullSceptreCharges(player, next);
  world.clearPlayerActions(player, false);
  world.playPlayerAnim(player, 'teleport_cast', 3);
  world.teleportPlayer(player, 0, BARBARIAN_SPAWN.x, BARBARIAN_SPAWN.z);
  world.sendSfx(player, 'teleport', BARBARIAN_SPAWN.x, BARBARIAN_SPAWN.z);
  if (next === 0 && itemId === 'skull_sceptre') {
    if (invSlot !== undefined) {
      world.removeItem(player, 'skull_sceptre', 1, { slot: invSlot, noted: false });
    } else if (player.equipment.weapon?.itemId === 'skull_sceptre') {
      delete player.equipment.weapon;
      player.metaVersion++;
      world.sendEquipment(player);
    }
    world.sendInventory(player);
    world.addChat(player, 'Your Skull sceptre crumbles to dust as you arrive in Barbarian Village!', 'alert');
  } else {
    world.addChat(player, `The Skull sceptre teleports you to Barbarian Village! (${next} charges remaining)`);
  }
  world.savePlayerDirty(player);
  return true;
}

const F2P_LAMP_SKILLS: readonly SkillId[] = [
  'attack',
  'strength',
  'defence',
  'hitpoints',
  'ranged',
  'prayer',
  'magic',
  'cooking',
  'woodcutting',
  'fishing',
  'firemaking',
  'crafting',
  'smithing',
  'mining',
  'runecrafting',
];

export function openAntiqueLampDialogue(world: WorldHost, player: ServerPlayer, slot: number): boolean {
  const showPage = (page: 0 | 1 | 2) => {
    const slice = F2P_LAMP_SKILLS.slice(page * 5, page * 5 + 5);
    const options = slice.map((sk) => ({
      id: `skill_${sk}`,
      label: `${SKILL_META[sk].name} (+300 XP)`,
    }));
    options.push({
      id: `page_${((page + 1) % 3) as 0 | 1 | 2}`,
      label: 'More skills...',
    });
    world.sendDialogue(player, {
      npcName: 'Antique Lamp (300 XP)',
      lines: ['A golden genie whispers: "Choose a skill to bless with 300 experience!"'],
      options,
      onOption: (optId) => {
        if (optId.startsWith('page_')) {
          showPage(Number(optId.slice(5)) as 0 | 1 | 2);
          return;
        }
        world.sendDialogue(player, null);
        const skill = optId.slice(6) as SkillId;
        if (!F2P_LAMP_SKILLS.includes(skill)) return;
        const removed = world.removeItem(player, 'antique_lamp_300', 1, { slot, noted: false });
        if (removed < 1) return;
        world.grantXp(player, skill, 300);
        world.sendInventory(player);
        world.sendSkills(player);
        world.sendSfx(player, 'quest_complete', player.x, player.z);
        world.addChat(player, `The Antique lamp vanishes in golden light! (+300 ${SKILL_META[skill].name} XP)`, 'milestone');
        world.savePlayerDirty(player, true);
      },
    });
  };
  showPage(0);
  return true;
}

// ============================================================================
// 4. MAKEOVER SALONS (HAIRDRESSER, THESSALIA'S CLOTHES, MAKEOVER MAGE)
// ============================================================================

const SALON_COSTS: Record<'hair' | 'clothes' | 'makeover', number> = {
  hair: 2000,
  clothes: 500,
  makeover: 3000,
};

export function openMakeoverSalon(
  world: WorldHost,
  player: ServerPlayer,
  mode: 'hair' | 'clothes' | 'makeover'
): void {
  world.sendJson(player, {
    t: 'makeover_salon_open',
    mode,
    costGp: SALON_COSTS[mode],
    appearance: { ...player.appearance },
  });
}

function clampFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

export function handleMakeoverSalonMessage(
  world: WorldHost,
  player: ServerPlayer,
  mode: 'hair' | 'clothes' | 'makeover',
  nextApp: PlayerAppearance
): boolean {
  if (player.dead || player.activeTradeId || !nextApp || typeof nextApp !== 'object') {
    return true;
  }
  const cost = SALON_COSTS[mode] ?? 500;
  if (world.countItem(player, 'coins', { includeNoted: false }) < cost) {
    world.addChat(player, `You need ${cost.toLocaleString()} coins for that makeover service.`);
    return true;
  }
  world.removeItem(player, 'coins', cost, { noted: false });

  // Apply only the subset belonging to that salon service (strict finite-int NaN guard!)
  if (mode === 'hair') {
    player.appearance.hairStyle = clampFiniteInt(nextApp.hairStyle, 0, 24, player.appearance.hairStyle);
    player.appearance.beardStyle = clampFiniteInt(nextApp.beardStyle, 0, 12, player.appearance.beardStyle);
    player.appearance.hairColor = clampFiniteInt(nextApp.hairColor, 0, 24, player.appearance.hairColor);
  } else if (mode === 'clothes') {
    player.appearance.torsoStyle = clampFiniteInt(nextApp.torsoStyle, 0, 14, player.appearance.torsoStyle);
    player.appearance.legsStyle = clampFiniteInt(nextApp.legsStyle, 0, 10, player.appearance.legsStyle);
    player.appearance.torsoColor = clampFiniteInt(nextApp.torsoColor, 0, 24, player.appearance.torsoColor);
    player.appearance.legsColor = clampFiniteInt(nextApp.legsColor, 0, 24, player.appearance.legsColor);
    player.appearance.feetColor = clampFiniteInt(nextApp.feetColor, 0, 12, player.appearance.feetColor);
  } else {
    player.appearance.gender = nextApp.gender === 1 ? 1 : 0;
    player.appearance.skinColor = clampFiniteInt(nextApp.skinColor, 0, 12, player.appearance.skinColor);
  }

  player.metaVersion++;
  player.dirty = true;
  world.sendJson(player, { t: 'modal_close' });
  world.sendInventory(player);
  world.sendFullSync(player);
  world.sendSfx(player, 'coins', player.x, player.z);
  world.addChat(player, `Makeover complete! You paid ${cost.toLocaleString()} coins.`, 'game');
  world.savePlayerDirty(player, true);
  return true;
}

// ============================================================================
// 5. ALL 10 MISSING F2P QUESTS + AGGIE / TUTORS / SALONS / ARIS / MILLIE NPC DIALOGUES
// ============================================================================

// Per-player 30-minute tutor cooldown map (in-memory ms timestamp)
const tutorCooldowns = new Map<string, number>();

/** Cleans per-session Stronghold quiz & tutor cooldown entries on player disconnect (0 leaks!). */
const muddyChestCooldowns = new Map<number, number>();
const MUDDY_CHEST_COOLDOWN_MS = 5 * 60 * 1000;

const WILDERNESS_OBELISK_CENTERS: readonly { id: string; x: number; z: number; wildyLevel: number }[] = [
  { id: 'obelisk_sw_13', x: 215, z: 386, wildyLevel: 13 },
  { id: 'obelisk_c_27', x: 320, z: 204, wildyLevel: 27 },
  { id: 'obelisk_e_27', x: 445, z: 228, wildyLevel: 27 },
  { id: 'obelisk_w_35', x: 240, z: 118, wildyLevel: 35 },
  { id: 'obelisk_nw_44', x: 183, z: 50, wildyLevel: 44 },
  { id: 'obelisk_ne_50', x: 530, z: 175, wildyLevel: 50 },
] as const;

export function clearPlayerExpansionState(playerId: number): void {
  activeStrongholdQuiz.delete(playerId);
  muddyChestCooldowns.delete(playerId);
  const prefix = `${playerId}:`;
  const suffix = `_${playerId}`;
  for (const key of tutorCooldowns.keys()) {
    if (key.startsWith(prefix) || key.endsWith(suffix)) tutorCooldowns.delete(key);
  }
}
const TUTOR_COOLDOWN_MS = 30 * 60 * 1000;

export function buildExpansionQuestNpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): ActiveDialogueStep | null {
  const base = {
    npcId: npc.id,
    npcName: npc.archetype.name,
    npcModelId: npc.archetype.modelId,
  };

  switch (npc.typeId) {
    // ========================================================================
    // QUEST 13: SHIELD OF ARRAV (1 QP, 600 gp) — Reldo, Baraek, Straven, Katrine, Haig Halen, King Roald
    // ========================================================================
    case 'reldo': {
      const soa = getStage(player, 'shield_of_arrav');
      const ks = getStage(player, 'the_knights_sword');

      // Priority: The Knight's Sword Imcando Dwarf info if active at stage 1
      if (ks === 1 && !player.tutorialFlags.ks_asked_reldo) {
        return {
          ...base,
          lines: [
            'Ah, the Imcando Dwarves! A proud race of master smiths, sadly thought to be mostly extinct.',
            'I did hear rumours that a lone Imcando dwarf named Thurgo still lives in a hut on Mudskipper Point, south of Port Sarim.',
            'Tip: Imcando dwarves adore Redberry Pie above all else!',
          ],
          onContinue: () => {
            player.tutorialFlags.ks_asked_reldo = true;
            player.dirty = true;
            world.addChat(player, 'Reldo told you to visit Thurgo on Mudskipper Point with a Redberry pie!');
          },
        };
      }

      if (soa === 0) {
        return {
          ...base,
          lines: [
            'Welcome to the Varrock Palace Library! Looking for an adventure?',
            'I recently found a book about the legendary Shield of Arrav — stolen long ago and split between two rival gangs in Varrock!',
          ],
          options: [
            { id: 'start_soa', label: 'Yes! I will recover the Shield of Arrav!' },
            { id: 'strange_device', label: 'Do you have a Strange Device for Beginner Clues?' },
            { id: 'bye', label: 'Just browsing, thanks.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_soa') {
              setStage(world, player, 'shield_of_arrav', 1);
              giveItemSafe(world, player, 'shield_of_arrav_book', 1);
              world.addChat(
                player,
                'Quest Started: Shield of Arrav! Speak to Baraek in Varrock Square (Phoenix Gang) or Charlie the Tramp (Black Arm Gang).',
                'milestone'
              );
            } else if (optId === 'strange_device') {
              if (!ownsAnywhere(world, player, 'strange_device')) {
                giveItemSafe(world, player, 'strange_device', 1);
                world.addChat(player, 'Reldo hands you a Strange device for Hot & Cold beginner clue scrolls!');
              } else {
                world.addChat(player, 'You already own a Strange device.');
              }
            }
          },
        };
      }
      if (soa >= 1 && soa < 4) {
        return {
          ...base,
          lines: [
            'Talk to Baraek in Varrock Square about the Phoenix Gang, or Charlie the Tramp by Varrock South Gate about the Black Arm Gang.',
            'Once you recover both halves of the Shield of Arrav, bring them to Curator Haig Halen at Varrock Museum!',
          ],
          options: [
            { id: 'strange_device', label: 'Could I get a Strange Device for Clue Scrolls?' },
            { id: 'ok', label: 'Thanks Reldo!' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'strange_device' && !ownsAnywhere(world, player, 'strange_device')) {
              giveItemSafe(world, player, 'strange_device', 1);
              world.addChat(player, 'Reldo hands you a Strange device.');
            }
          },
        };
      }
      return {
        ...base,
        lines: ['Hello again, scholar! King Roald is thrilled to have the Shield of Arrav back in Varrock.'],
        options: [
          { id: 'strange_device', label: 'Could I borrow a Strange Device?' },
          { id: 'bye', label: 'Farewell.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'strange_device' && !ownsAnywhere(world, player, 'strange_device')) {
            giveItemSafe(world, player, 'strange_device', 1);
            world.addChat(player, 'Reldo hands you a Strange device.');
          }
        },
      };
    }

    case 'baraek': {
      const soa = getStage(player, 'shield_of_arrav');
      return {
        ...base,
        lines: [
          'Fine furs for sale! Bear fur, wolf fur, finest pelts in Varrock!',
          ...(soa === 1 ? ['Wait... are you asking about the Phoenix Gang? Information costs 20 coins...'] : []),
        ],
        options: [
          ...(soa === 1 ? [{ id: 'phoenix_tip', label: 'Pay 20 coins for Phoenix Gang info.' }] : []),
          { id: 'shop', label: 'Can I see your fur stall?' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'shop') {
            openShop(world, player, 'baraek_furs');
          } else if (optId === 'phoenix_tip') {
            if (world.countItem(player, 'coins') < 20) {
              world.addChat(player, 'You need 20 coins to bribe Baraek.');
              return;
            }
            world.removeItem(player, 'coins', 20);
            world.sendInventory(player);
            player.tutorialFlags.soa_baraek_paid = true;
            player.dirty = true;
            world.addChat(
              player,
              'Baraek whispers: "Head down the ladder south of the Blue Moon Inn and speak to Straven. Mention you know who they are!"'
            );
          }
        },
      };
    }

    case 'straven': {
      const soa = getStage(player, 'shield_of_arrav');
      if (soa === 1) {
        if (world.countItem(player, 'intel_report') > 0) {
          return {
            ...base,
            lines: [
              'Well done! You dealt with Jonny the Beard and recovered our Intel Report!',
              'Welcome to the Phoenix Gang. Take the Weapon Store Key and our Left Half of the Shield of Arrav!',
              'Tip: You can trade the Right Half with a Black Arm member — OR ask Katrine/Curator Haig Halen for solo assistance!',
            ],
            onContinue: () => {
              world.removeItem(player, 'intel_report', 1);
              player.tutorialFlags.soa_gang_phoenix = true;
              giveItemSafe(world, player, 'weapon_store_key', 1);
              giveItemSafe(world, player, 'arrav_shield_left', 1);
              setStage(world, player, 'shield_of_arrav', 2);
              world.addChat(player, 'You joined the Phoenix Gang and obtained the Left Half of the Shield of Arrav!', 'milestone');
            },
          };
        }
        return {
          ...base,
          lines: [
            'Who let you in here? Want to join the Phoenix Gang?',
            'Prove yourself: go to the Blue Moon Inn, defeat Jonny the Beard, and bring me his Intel Report!',
          ],
          options: [
            { id: 'accept', label: 'Consider it done!' },
            { id: 'bye', label: 'Maybe later.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'accept') {
              player.tutorialFlags.soa_straven_task = true;
              player.dirty = true;
              world.addChat(player, 'Straven tasked you with defeating Jonny the Beard in the Blue Moon Inn for his Intel report!');
            }
          },
        };
      }
      if (soa === 2 && !ownsAnywhere(world, player, 'arrav_shield_left')) {
        return {
          ...base,
          lines: ['Need another copy of the Phoenix left half of the shield? Take this one and stay discreet.'],
          onContinue: () => giveItemSafe(world, player, 'arrav_shield_left', 1),
        };
      }
      return { ...base, lines: ['Keep your head down, Phoenix brother.'] };
    }

    case 'katrine': {
      const soa = getStage(player, 'shield_of_arrav');
      if (soa === 1) {
        if (world.countItem(player, 'phoenix_crossbow') >= 2) {
          return {
            ...base,
            lines: [
              'Two genuine Phoenix Crossbows! You have guts — welcome to the Black Arm Gang!',
              'Take our Right Half of the Shield of Arrav from the vault!',
            ],
            onContinue: () => {
              world.removeItem(player, 'phoenix_crossbow', 2);
              player.tutorialFlags.soa_gang_blackarm = true;
              giveItemSafe(world, player, 'arrav_shield_right', 1);
              setStage(world, player, 'shield_of_arrav', 2);
              world.addChat(player, 'You joined the Black Arm Gang and obtained the Right Half of the Shield of Arrav!', 'milestone');
            },
          };
        }
        return {
          ...base,
          lines: [
            'Want to join the Black Arm Gang? Steal 2 Phoenix Crossbows from the Phoenix Weapon Store in south-east Varrock and bring them to me!',
          ],
          options: [
            { id: 'ok', label: 'I will get those crossbows!' },
            { id: 'solo_key', label: 'Can you sneak me into their storeroom?' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'solo_key' && !ownsAnywhere(world, player, 'weapon_store_key')) {
              giveItemSafe(world, player, 'weapon_store_key', 1);
              world.addChat(player, 'Katrine slips you a copied Weapon store key for the Phoenix storeroom.');
            }
          },
        };
      }
      if (soa === 2 && !ownsAnywhere(world, player, 'arrav_shield_right')) {
        return {
          ...base,
          lines: ['Here is the Black Arm right half of the Shield of Arrav — bring both halves to Curator Haig Halen!'],
          onContinue: () => giveItemSafe(world, player, 'arrav_shield_right', 1),
        };
      }
      return { ...base, lines: ['The Black Arm Gang watches these streets.'] };
    }

    case 'curator_haig_halen': {
      const soa = getStage(player, 'shield_of_arrav');
      if (soa === 2) {
        const hasLeft = world.countItem(player, 'arrav_shield_left') > 0;
        const hasRight = world.countItem(player, 'arrav_shield_right') > 0;
        if (hasLeft && hasRight) {
          return {
            ...base,
            lines: [
              'Astonishing!! Both halves of the lost Shield of Arrav!',
              'Let me bind them together and issue you the official Museum Certificate for King Roald!',
            ],
            onContinue: () => {
              world.removeItem(player, 'arrav_shield_left', 1);
              world.removeItem(player, 'arrav_shield_right', 1);
              giveItemSafe(world, player, 'arrav_certificate', 1);
              setStage(world, player, 'shield_of_arrav', 3);
              world.addChat(player, 'Curator Haig Halen gives you the Shield of Arrav Certificate! Deliver it to King Roald.');
            },
          };
        }
        if (hasLeft || hasRight) {
          return {
            ...base,
            lines: [
              'Incredible! You recovered one half of the Shield of Arrav!',
              'Normally you trade the matching half with a rival gang partner — or I can match it with our museum archive copy so you can present the full Certificate to King Roald!',
            ],
            options: [
              { id: 'certify_solo', label: 'Match with archive half & certify for King Roald!' },
              { id: 'wait', label: 'I will bring the other half myself.' },
            ],
            onOption: (optId) => {
              world.sendDialogue(player, null);
              if (optId === 'certify_solo') {
                if (hasLeft) world.removeItem(player, 'arrav_shield_left', 1);
                else world.removeItem(player, 'arrav_shield_right', 1);
                giveItemSafe(world, player, 'arrav_certificate', 1);
                setStage(world, player, 'shield_of_arrav', 3);
                world.addChat(player, 'Curator Haig Halen completes the restoration and hands you the Certificate for King Roald!');
              }
            },
          };
        }
      }
      return { ...base, lines: ['Welcome to the Varrock Museum! Please do not touch the exhibits.'] };
    }

    case 'king_roald': {
      const soa = getStage(player, 'shield_of_arrav');
      if (soa === 3 && world.countItem(player, 'arrav_certificate') > 0) {
        return {
          ...base,
          lines: [
            'By Saradomin! Curator Haig Halen\'s seal — the Shield of Arrav has returned to Varrock at last!',
            'Accept this royal reward of 600 gold coins with my eternal gratitude!',
          ],
          onContinue: () => {
            world.removeItem(player, 'arrav_certificate', 1);
            completeQuest(world, player, 'shield_of_arrav');
          },
        };
      }
      return {
        ...base,
        lines: ['Greetings, citizen of Varrock! Speak to Reldo in my library if you wish to serve the crown.'],
      };
    }

    // ========================================================================
    // QUEST 14: PRINCE ALI RESCUE (3 QP, 700 gp + Free Al Kharid Toll Gate!)
    // ========================================================================
    case 'hassan': {
      const par = getStage(player, 'prince_ali_rescue');
      if (par === 0) {
        return {
          ...base,
          lines: [
            'Greetings, traveller! Al Kharid faces a terrible crisis: Prince Ali has been kidnapped by Lady Keli and locked in Draynor Jail!',
            'Will you help our spymaster Osman rescue Prince Ali?',
          ],
          options: [
            { id: 'start_par', label: 'Yes! I will rescue Prince Ali!' },
            { id: 'no', label: 'Not right now.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_par') {
              setStage(world, player, 'prince_ali_rescue', 1);
              world.addChat(player, 'Quest Started: Prince Ali Rescue! Speak to Osman outside Al Kharid Palace.', 'milestone');
            }
          },
        };
      }
      if (par === 4) {
        return {
          ...base,
          lines: [
            'Prince Ali arrived safely back in the palace thanks to your brilliant disguise!',
            'Take 700 gold coins, and I decree you shall NEVER pay the Al Kharid Toll Gate fee again!',
          ],
          onContinue: () => completeQuest(world, player, 'prince_ali_rescue'),
        };
      }
      if (par >= 5) {
        return { ...base, lines: ['Welcome, honoured friend of Al Kharid! Pass our border gate freely forever.'] };
      }
      return { ...base, lines: ['Please hurry — speak to Osman outside the palace to plan Prince Ali\'s rescue!'] };
    }

    case 'osman': {
      const par = getStage(player, 'prince_ali_rescue');
      if (par === 1) {
        return {
          ...base,
          lines: [
            'To smuggle Prince Ali past Lady Keli, we need a complete disguise and a copy of her jail key:',
            '1. A Blonde Wig (3 Balls of Wool to Ned -> Wig, then dye with Yellow Dye from Aggie).',
            '2. Skin Paste (from Aggie: Ashes + Redberries + Pot of Flour + Bucket of Water) & a Pink Skirt (Thessalia).',
            '3. Press Soft Clay onto Lady Keli\'s key at Draynor Jail and bring me the Key Print + 1 Bronze Bar!',
          ],
          onContinue: () => {
            setStage(world, player, 'prince_ali_rescue', 2);
            world.addChat(player, 'Osman outlined the Prince Ali disguise plan. Collect the items and bring him the Key Print + Bronze Bar!');
          },
        };
      }
      if (par === 2) {
        if (world.countItem(player, 'soft_clay_imprint') > 0 && world.countItem(player, 'bronze_bar') > 0) {
          return {
            ...base,
            lines: [
              'Masterful! Give me that clay key print and bronze bar...',
              'Here is a perfect duplicate Bronze Key! Now head to Draynor Jail with 3 Beers for Guard Joe, a Rope for Lady Keli, and the disguise for Prince Ali!',
            ],
            onContinue: () => {
              world.removeItem(player, 'soft_clay_imprint', 1);
              world.removeItem(player, 'bronze_bar', 1);
              giveItemSafe(world, player, 'bronze_key', 1);
              setStage(world, player, 'prince_ali_rescue', 3);
              world.addChat(player, 'Osman forged the Bronze key! Rescue Prince Ali from Draynor Jail!');
            },
          };
        }
        return {
          ...base,
          lines: ['Bring me Lady Keli\'s Key Print (made with Soft Clay at Draynor Jail) and 1 Bronze Bar so I can forge the Bronze Key!'],
        };
      }
      if (par === 3 && !ownsAnywhere(world, player, 'bronze_key')) {
        return {
          ...base,
          lines: ['Lost the duplicate Bronze Key? Here is a spare — go free Prince Ali!'],
          onContinue: () => giveItemSafe(world, player, 'bronze_key', 1),
        };
      }
      return { ...base, lines: ['You have the makings of a true spymaster.'] };
    }

    case 'lady_keli': {
      const par = getStage(player, 'prince_ali_rescue');
      if (par === 2) {
        return {
          ...base,
          lines: [
            'Halt! I am Lady Keli, the most feared bandit leader in all Gielinor!',
            'Nobody can break into my jail — I keep the only key right here on my belt!',
          ],
          options: [
            { id: 'imprint', label: 'Can I admire your famous key up close? (Press Soft Clay)' },
            { id: 'bye', label: 'I will be going now.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'imprint') {
              if (world.countItem(player, 'soft_clay') < 1) {
                world.addChat(player, 'You need Soft clay (use water on Clay) to make an imprint of Lady Keli\'s key!');
                return;
              }
              world.removeItem(player, 'soft_clay', 1);
              giveItemSafe(world, player, 'soft_clay_imprint', 1);
              world.addChat(player, 'While flattering Lady Keli, you press her key neatly into the Soft clay! Return to Osman.');
            }
          },
        };
      }
      if (par === 3) {
        if (!player.tutorialFlags.par_joe_drunk) {
          return {
            ...base,
            lines: ['Guard Joe is watching every move you make! You can\'t touch me while he\'s sober!'],
          };
        }
        return {
          ...base,
          lines: ['Hey! Why is Joe snoring?! What are you doing with that rope?!'],
          options: [
            { id: 'tie_keli', label: 'Tie up Lady Keli with your Rope!' },
            { id: 'cancel', label: 'Never mind.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'tie_keli') {
              if (world.countItem(player, 'rope') < 1) {
                world.addChat(player, 'You need a Rope (bought from Ned in Draynor Village) to tie up Lady Keli!');
                return;
              }
              world.removeItem(player, 'rope', 1);
              world.sendInventory(player);
              player.tutorialFlags.par_keli_tied = true;
              player.dirty = true;
              world.addChat(player, 'You swiftly tie up Lady Keli and stuff her in the cupboard! Unlock Prince Ali\'s cell now!');
            }
          },
        };
      }
      return { ...base, lines: ['Move along before I have my mercenaries toss you in the sea!'] };
    }

    case 'guard_joe': {
      const par = getStage(player, 'prince_ali_rescue');
      if (par === 3 && !player.tutorialFlags.par_joe_drunk) {
        return {
          ...base,
          lines: ['*Yawn* Guard duty is thirsty work... I\'d do anything for three cold Beers right now.'],
          options: [
            { id: 'give_beers', label: 'Give Guard Joe 3 Beers!' },
            { id: 'bye', label: 'Stay alert, Joe.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'give_beers') {
              if (world.countItem(player, 'beer') < 3) {
                world.addChat(player, 'You need 3 Beers to get Guard Joe drunk.');
                return;
              }
              world.removeItem(player, 'beer', 3);
              world.sendInventory(player);
              player.tutorialFlags.par_joe_drunk = true;
              player.dirty = true;
              world.addChat(player, 'Guard Joe chugs all three beers and nods off snoring! Now tie up Lady Keli with a Rope!');
            }
          },
        };
      }
      return { ...base, lines: [player.tutorialFlags.par_joe_drunk ? '*Hic!* Everything is... *zzz*... totally fine...' : 'Move along, citizen.'] };
    }

    case 'prince_ali': {
      const par = getStage(player, 'prince_ali_rescue');
      if (par === 3) {
        if (!player.tutorialFlags.par_keli_tied) {
          return {
            ...base,
            lines: ['Psst! Get Guard Joe drunk with 3 Beers and tie up Lady Keli with a Rope before freeing me!'],
          };
        }
        const hasKey = world.countItem(player, 'bronze_key') > 0;
        const hasWig = world.countItem(player, 'blonde_wig') > 0;
        const hasPaste = world.countItem(player, 'skin_paste') > 0;
        const hasSkirt = world.countItem(player, 'pink_skirt') > 0;
        if (hasKey && hasWig && hasPaste && hasSkirt) {
          return {
            ...base,
            lines: [
              'You brought the Bronze Key, Blonde Wig, Skin Paste, and Pink Skirt!',
              'I will slip out disguised as Lady Keli — meet Chancellor Hassan in Al Kharid Palace for your reward!',
            ],
            onContinue: () => {
              world.removeItem(player, 'bronze_key', 1);
              world.removeItem(player, 'blonde_wig', 1);
              world.removeItem(player, 'skin_paste', 1);
              world.removeItem(player, 'pink_skirt', 1);
              world.sendInventory(player);
              setStage(world, player, 'prince_ali_rescue', 4);
              world.addChat(player, 'Prince Ali dons the disguise and escapes to Al Kharid! Return to Chancellor Hassan!', 'milestone');
            },
          };
        }
        const missing: string[] = [];
        if (!hasKey) missing.push('Bronze key');
        if (!hasWig) missing.push('Blonde wig');
        if (!hasPaste) missing.push('Skin paste');
        if (!hasSkirt) missing.push('Pink skirt');
        return { ...base, lines: [`I still need: ${missing.join(', ')} to escape safely!`] };
      }
      return { ...base, lines: ['Thank you again for my freedom, brave adventurer!'] };
    }

    // ========================================================================
    // QUEST 15: BLACK KNIGHTS' FORTRESS (3 QP, 2,500 gp, 12 QP REQ!)
    // ========================================================================
    case 'sir_amik_varze': {
      const bkf = getStage(player, 'black_knights_fortress');
      if (bkf === 0) {
        if (player.questPoints < 12) {
          return {
            ...base,
            lines: [
              `Greetings, adventurer! I have an urgent secret mission, but I only trust proven heroes with at least 12 Quest Points.`,
              `You currently hold ${player.questPoints} QP. Return once you have earned 12 Quest Points!`,
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Ah, a proven hero! Our spies report the Black Knights have brewed a terrifying secret weapon inside their fortress north of Ice Mountain.',
            'Will you infiltrate the Black Knights\' Fortress disguised in a Bronze Med Helm and Iron Chainbody and sabotage their weapon?',
          ],
          options: [
            { id: 'start_bkf', label: 'I accept this mission for Falador!' },
            { id: 'no', label: 'Not right now.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_bkf') {
              setStage(world, player, 'black_knights_fortress', 1);
              world.addChat(
                player,
                "Quest Started: Black Knights' Fortress! Equip a Bronze med helm + Iron chainbody and bring a regular Cabbage!",
                'milestone'
              );
            }
          },
        };
      }
      if (bkf === 3) {
        return {
          ...base,
          lines: [
            'Magnificent work! Dropping a regular Cabbage into the Witch\'s invincibility potion ruined the Black Knights\' entire plot!',
            'Accept 2,500 gold coins from the treasury of the White Knights!',
          ],
          onContinue: () => completeQuest(world, player, 'black_knights_fortress'),
        };
      }
      if (bkf >= 4) {
        return { ...base, lines: ['Falador owes you a great debt, hero of the White Knights!'] };
      }
      return {
        ...base,
        lines: [
          'Wear a Bronze med helm and Iron chainbody to slip into the Black Knights\' Fortress north of Ice Mountain.',
          'Listen at the secret grill, then drop a normal Cabbage (NOT from Draynor Manor!) into their cauldron!',
        ],
      };
    }

    // ========================================================================
    // QUEST 16: WITCH'S POTION (1 QP, 325 Magic XP) — Hetty in Rimmington
    // ========================================================================
    case 'hetty': {
      const wp = getStage(player, 'witchs_potion');
      if (wp === 0) {
        return {
          ...base,
          lines: [
            'Heh heh... What could you want with an old witch like me?',
            'Wait — I sense latent magical power within you! Help me brew my dark potion and I shall awaken it!',
          ],
          options: [
            { id: 'start_wp', label: 'Yes! I am in search of a quest.' },
            { id: 'no', label: 'No thanks, I prefer normal magic.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_wp') {
              setStage(world, player, 'witchs_potion', 1);
              world.addChat(
                player,
                "Quest Started: Witch's Potion! Bring Hetty: Burnt meat, Eye of newt (Betty), an Onion, and a Rat's tail!",
                'milestone'
              );
            }
          },
        };
      }
      if (wp === 1) {
        const hasMeat = world.countItem(player, 'burnt_meat') > 0;
        const hasNewt = world.countItem(player, 'eye_of_newt') > 0;
        const hasOnion = world.countItem(player, 'onion') > 0;
        const hasTail = world.countItem(player, 'rats_tail') > 0;
        if (hasMeat && hasNewt && hasOnion && hasTail) {
          return {
            ...base,
            lines: [
              'Splendid! Burnt meat, Eye of newt, Onion, and a Rat\'s tail! *Hetty tosses them into her bubbling cauldron.*',
              'Now drink from my cauldron to complete the ritual!',
            ],
            onContinue: () => {
              world.removeItem(player, 'burnt_meat', 1);
              world.removeItem(player, 'eye_of_newt', 1);
              world.removeItem(player, 'onion', 1);
              world.removeItem(player, 'rats_tail', 1);
              world.sendInventory(player);
              setStage(world, player, 'witchs_potion', 2);
              world.addChat(player, "Hetty's potion is ready! Drink from Hetty's cauldron to finish Witch's Potion!");
            },
          };
        }
        const missing: string[] = [];
        if (!hasMeat) missing.push('Burnt meat');
        if (!hasNewt) missing.push('Eye of newt');
        if (!hasOnion) missing.push('Onion');
        if (!hasTail) missing.push("Rat's tail");
        return { ...base, lines: [`Bring me all four ingredients: ${missing.join(', ')}.`] };
      }
      if (wp === 2) {
        return { ...base, lines: ['Go on — drink from my cauldron! (Or click here to sip it right now.)'], options: [{ id: 'drink_now', label: 'Drink from Hetty\'s Cauldron' }, { id: 'later', label: 'Wait a moment.' }], onOption: (optId) => { world.sendDialogue(player, null); if (optId === 'drink_now') completeQuest(world, player, 'witchs_potion'); } };
      }
      return { ...base, lines: ['Heh heh... How goes your magical journey, apprentice?'] };
    }

    // ========================================================================
    // QUEST 17: THE KNIGHT'S SWORD (1 QP, 12,725 Smithing XP!) — Squire & Thurgo
    // ========================================================================
    case 'squire': {
      const ks = getStage(player, 'the_knights_sword');
      if (ks === 0) {
        return {
          ...base,
          lines: [
            'Oh no! I am in terrible trouble — I lost Sir Vyvin\'s treasured family heirloom sword!',
            'Only an Imcando Dwarf knows how to forge a replacement. Will you help me find one?',
          ],
          options: [
            { id: 'start_ks', label: 'Don\'t worry, I will find a replacement sword!' },
            { id: 'no', label: 'Sorry, I am busy.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_ks') {
              setStage(world, player, 'the_knights_sword', 1);
              world.addChat(player, "Quest Started: The Knight's Sword! Ask Reldo in Varrock Library about Imcando Dwarves.", 'milestone');
            }
          },
        };
      }
      if (ks === 4 && world.countItem(player, 'blurite_sword') > 0) {
        return {
          ...base,
          lines: [
            'A genuine Blurite Sword! It looks IDENTICAL to Sir Vyvin\'s heirloom — you saved my life!',
            'Let me share everything I learned watching the White Knight smiths!',
          ],
          onContinue: () => {
            world.removeItem(player, 'blurite_sword', 1);
            world.sendInventory(player);
            completeQuest(world, player, 'the_knights_sword');
          },
        };
      }
      if (ks >= 5) {
        return { ...base, lines: ['Sir Vyvin never suspected a thing! Thank you again!'] };
      }
      return { ...base, lines: ['Please hurry — ask Reldo about the Imcando Dwarves, then visit Thurgo on Mudskipper Point!'] };
    }

    case 'thurgo': {
      const ks = getStage(player, 'the_knights_sword');
      if (ks === 1) {
        if (world.countItem(player, 'redberry_pie') > 0) {
          return {
            ...base,
            lines: [
              'Ooh! Is that a freshly baked Redberry Pie?! *Munch munch!* Best pie in Asgarnia!',
              'For a friend who brings Redberry Pie, I\'ll gladly forge a Faladian Knight\'s Sword — just bring me a picture of what it looks like!',
            ],
            onContinue: () => {
              world.removeItem(player, 'redberry_pie', 1);
              world.sendInventory(player);
              setStage(world, player, 'the_knights_sword', 2);
              world.addChat(player, "Thurgo loves Redberry pie! Search Sir Vyvin's cupboard on the 2nd floor of White Knights' Castle for a Portrait!");
            },
          };
        }
        return { ...base, lines: ['*Grumble* Leave me alone... unless you happen to have a delicious Redberry Pie!'] };
      }
      if (ks === 2) {
        if (world.countItem(player, 'sword_portrait') > 0) {
          return {
            ...base,
            lines: [
              'Aye! That portrait shows the exact blade! Bring me 1 Blurite Ore (from the Asgarnian Ice Dungeon right north of here) and 2 Iron Bars!',
            ],
            onContinue: () => {
              world.removeItem(player, 'sword_portrait', 1);
              world.sendInventory(player);
              setStage(world, player, 'the_knights_sword', 3);
              world.addChat(player, 'Thurgo studied the portrait! Bring him 1 Blurite ore (10 Mining, Ice Dungeon) + 2 Iron bars.');
            },
          };
        }
        return { ...base, lines: ['Find a portrait of Sir Vyvin\'s sword in White Knights\' Castle 2F cupboard and bring it to me!'] };
      }
      if (ks === 3) {
        if (world.countItem(player, 'blurite_ore') > 0 && world.countItem(player, 'iron_bar') >= 2) {
          return {
            ...base,
            lines: [
              '*Clang! Clang! Hiss!* There she is — a gleaming Blurite Sword worthy of the Imcando name!',
              'Deliver it straight back to that nervous Squire in Falador!',
            ],
            onContinue: () => {
              world.removeItem(player, 'blurite_ore', 1);
              world.removeItem(player, 'iron_bar', 2);
              giveItemSafe(world, player, 'blurite_sword', 1);
              setStage(world, player, 'the_knights_sword', 4);
              world.addChat(player, 'Thurgo forged the Blurite sword! Deliver it to the Squire in Falador Castle Courtyard!');
            },
          };
        }
        return { ...base, lines: ['Bring me 1 Blurite Ore and 2 Iron Bars and I\'ll hammer out that sword!'] };
      }
      if (ks === 4 && !ownsAnywhere(world, player, 'blurite_sword')) {
        return { ...base, lines: ['Need another Blurite sword? Bring 1 Blurite ore and 2 Iron bars anytime!'] };
      }
      return { ...base, lines: ['Nothing beats smithing by the sea... except maybe Redberry Pie!'] };
    }

    // ========================================================================
    // QUEST 18: PIRATE'S TREASURE (2 QP, 450 gp + Gold Ring + Emerald)
    // ========================================================================
    case 'redbeard_frank': {
      const pt = getStage(player, 'pirates_treasure');
      if (pt === 0) {
        return {
          ...base,
          lines: [
            'Arrr, matey! I know where One-Eyed Hector buried his treasure, and I\'ll share it with ye for one small favour!',
            'Bring me a bottle of genuine Karamjan Rum from Musa Point — watch out for the Customs Officer!',
          ],
          options: [
            { id: 'start_pt', label: 'Arrr! I will fetch ye some Karamjan Rum!' },
            { id: 'no', label: 'No thanks, pirate.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_pt') {
              setStage(world, player, 'pirates_treasure', 1);
              world.addChat(
                player,
                "Quest Started: Pirate's Treasure! Sail to Karamja, buy Karamjan rum, smuggle it in Luthas's banana crate -> Wydin's backroom!",
                'milestone'
              );
            }
          },
        };
      }
      if (pt === 1 && world.countItem(player, 'karamjan_rum') > 0) {
        return {
          ...base,
          lines: [
            'Blimey! Real Karamjan Rum! *Glug glug!* A deal\'s a deal, matey!',
            'Take this Chest Key to the upstairs room of the Blue Moon Inn in Varrock and open Hector\'s chest!',
          ],
          onContinue: () => {
            world.removeItem(player, 'karamjan_rum', 1);
            giveItemSafe(world, player, 'chest_key', 1);
            setStage(world, player, 'pirates_treasure', 2);
            world.addChat(player, 'Redbeard Frank gave you the Chest key! Open Hector\'s chest upstairs in the Blue Moon Inn.');
          },
        };
      }
      if (pt === 2 && !ownsAnywhere(world, player, 'chest_key')) {
        return {
          ...base,
          lines: ['Lost me Chest Key, did ye? Here\'s another — upstairs at the Blue Moon Inn!'],
          onContinue: () => giveItemSafe(world, player, 'chest_key', 1),
        };
      }
      return { ...base, lines: [pt >= 4 ? 'Good on ye for findin\' Hector\'s gold, matey!' : 'Bring me Karamjan Rum from Musa Point, matey!'] };
    }

    case 'luthas': {
      const pt = getStage(player, 'pirates_treasure');
      const packed = getBitCounter(player, 'luthas_bananas', 4);
      if (packed >= 10) {
        return {
          ...base,
          lines: [
            'All 10 bananas packed neatly! I\'ll ship this crate straight to Wydin\'s Food Store in Port Sarim. Here\'s your 30 gold coins!',
          ],
          onContinue: () => {
            setBitCounter(player, 'luthas_bananas', 0, 4);
            if (player.tutorialFlags.pt_rum_in_crate) {
              player.tutorialFlags.pt_rum_at_wydin = true;
              delete player.tutorialFlags.pt_rum_in_crate;
            }
            giveItemSafe(world, player, 'coins', 30);
            world.addChat(
              player,
              player.tutorialFlags.pt_rum_at_wydin
                ? "Luthas ships the crate (with your hidden Karamjan rum!) to Wydin's Food Store in Port Sarim!"
                : 'Luthas pays you 30 coins for packing the banana crate!'
            );
          },
        };
      }
      return {
        ...base,
        lines: [
          `Hello! Looking for work? Pack 10 Bananas into my shipping crate outside for 30 coins! (${packed}/10 packed)`,
          ...(pt === 1 ? ['(Psst: You can also Use Karamjan rum on the crate before shipping!)'] : []),
        ],
        options: [
          { id: 'pack_now', label: 'Pack my inventory Bananas into the crate!' },
          { id: 'hide_rum', label: 'Hide Karamjan Rum inside the banana crate!' },
          { id: 'bye', label: 'Be right back.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'pack_now') {
            const need = 10 - packed;
            const have = world.countItem(player, 'banana');
            const add = Math.min(need, have);
            if (add <= 0) {
              world.addChat(player, 'Pick Bananas from the plantation trees outside first!');
              return;
            }
            world.removeItem(player, 'banana', add);
            world.sendInventory(player);
            setBitCounter(player, 'luthas_bananas', packed + add, 4);
            world.addChat(player, `You pack ${add} banana(s) into Luthas's crate (${packed + add}/10).`);
          } else if (optId === 'hide_rum') {
            if (world.countItem(player, 'karamjan_rum') < 1) {
              world.addChat(player, 'Buy Karamjan rum from Zambo at the Dead Man\'s Chest bar first!');
              return;
            }
            world.removeItem(player, 'karamjan_rum', 1);
            world.sendInventory(player);
            player.tutorialFlags.pt_rum_in_crate = true;
            player.dirty = true;
            world.addChat(player, 'You cleverly stash the Karamjan rum beneath the bananas in Luthas\'s crate!');
          }
        },
      };
    }

    case 'wydin': {
      if (player.tutorialFlags.pt_rum_at_wydin) {
        const wearingApron = player.equipment.body?.itemId === 'white_apron';
        return {
          ...base,
          lines: [
            'Welcome to Wydin\'s Food Store!',
            wearingApron
              ? 'Ah, nice White Apron — you can check the banana crate in my backroom!'
              : 'Looking for a backroom job? Put on a White Apron first!',
          ],
          options: [
            ...(wearingApron ? [{ id: 'get_rum', label: 'Search the shipped banana crate for Karamjan Rum!' }] : []),
            { id: 'shop', label: 'Browse Wydin\'s Food Store.' },
            { id: 'bye', label: 'Goodbye.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'shop') {
              openShop(world, player, 'wydin_food');
            } else if (optId === 'get_rum') {
              delete player.tutorialFlags.pt_rum_at_wydin;
              giveItemSafe(world, player, 'karamjan_rum', 1);
              world.addChat(player, 'You pull your smuggled Karamjan rum out of the banana crate! Bring it to Redbeard Frank!');
            }
          },
        };
      }
      return {
        ...base,
        lines: ['Welcome to Wydin\'s Food Store! Fresh groceries and white aprons!'],
        options: [
          { id: 'shop', label: 'Yes please, show me your stock.' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'shop') openShop(world, player, 'wydin_food');
        },
      };
    }

    // ========================================================================
    // QUEST 19: MISTHALIN MYSTERY (1 QP, 600 Crafting XP + Uncut Gems)
    // ========================================================================
    case 'abigale': {
      const mm = getStage(player, 'misthalin_mystery');
      if (mm === 0) {
        return {
          ...base,
          lines: [
            'Help! Someone locked my boyfriend inside the spooky manor here in Lumbridge Swamp, and a masked killer is stalking the halls!',
            'Please — take the Manor Key and uncover the truth!',
          ],
          options: [
            { id: 'start_mm', label: 'I will solve this mystery and save him!' },
            { id: 'no', label: 'Sounds too spooky for me.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_mm') {
              setStage(world, player, 'misthalin_mystery', 1);
              giveItemSafe(world, player, 'manor_key', 1);
              world.addChat(
                player,
                'Quest Started: Misthalin Mystery! Inspect the manor clues & solve the D-E-A-D piano puzzle!',
                'milestone'
              );
            }
          },
        };
      }
      if (mm === 1) {
        return {
          ...base,
          lines: [
            'You found a sheet of music by the manor piano with four chilling letters: D - E - A - D!',
            'Play the correct notes on the piano to unlock the secret compartment and grab the Hand Mirror!',
          ],
          options: [
            { id: 'play_dead', label: 'Play notes D - E - A - D on the manor piano!' },
            { id: 'play_wrong', label: 'Play notes C - A - G - E.' },
            { id: 'bye', label: 'I will keep searching.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'play_dead') {
              giveItemSafe(world, player, 'emerald_key', 1);
              giveItemSafe(world, player, 'hand_mirror', 1);
              setStage(world, player, 'misthalin_mystery', 2);
              world.addChat(player, 'Click! A hidden compartment pops open — you obtain the Emerald key and Hand mirror! Confront the masked killer!');
            } else if (optId === 'play_wrong') {
              world.addChat(player, 'Nothing happens — check the musical clue letters again!');
            }
          },
        };
      }
      if (mm === 2) {
        return {
          ...base,
          lines: [
            'Wait a second... Abigale\'s cloak matches the masked killer\'s robes! Suddenly a ruby-powered spell bolts toward you!',
            'Quick — raise your Hand Mirror to reflect the killer\'s magic back!',
          ],
          options: [
            { id: 'reflect', label: 'Raise the Hand Mirror to reflect the magic bolt!' },
            { id: 'dodge', label: 'Duck and retreat!' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'reflect') {
              if (world.countItem(player, 'hand_mirror') < 1) {
                giveItemSafe(world, player, 'hand_mirror', 1);
              }
              world.sendSfx(player, 'magic_hit', player.x, player.z);
              setStage(world, player, 'misthalin_mystery', 3);
              world.addChat(player, 'Your Hand mirror reflects the dark spell straight back — the killer is defeated! Talk to Abigale to conclude!');
            } else {
              world.addChat(player, 'You dodge out of the way — try reflecting the spell with the Hand mirror!');
            }
          },
        };
      }
      if (mm === 3) {
        return {
          ...base,
          lines: [
            'The mystery of the swamp manor is finally solved! Take these precious uncut gems from the manor vault!',
          ],
          onContinue: () => {
            world.removeItem(player, 'manor_key', 1);
            world.removeItem(player, 'emerald_key', 1);
            world.removeItem(player, 'hand_mirror', 1);
            world.sendInventory(player);
            completeQuest(world, player, 'misthalin_mystery');
          },
        };
      }
      return { ...base, lines: ['The swamp manor is quiet at last.'] };
    }

    // ========================================================================
    // QUEST 20: THE CORSAIR CURSE (2 QP + Unlocks Corsair Cove Dungeon!)
    // ========================================================================
    case 'captain_tock': {
      const cc = getStage(player, 'the_corsair_curse');
      if (cc === 0) {
        return {
          ...base,
          lines: [
            'Ahoy, landlubber! My corsair crew fell violently ill after landing at Corsair Cove, and they reckon an ogre cursed us!',
            'Will ye sail with me to Corsair Cove and investigate what really happened?',
          ],
          options: [
            { id: 'start_cc', label: 'Aye, Captain! Take me to Corsair Cove!' },
            { id: 'sail', label: 'Just sail me to Corsair Cove.' },
            { id: 'no', label: 'Not right now.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_cc') {
              setStage(world, player, 'the_corsair_curse', 1);
              world.teleportPlayer(player, CORSAIR_DOCK.plane, CORSAIR_DOCK.x, CORSAIR_DOCK.z);
              world.sendSfx(player, 'teleport', CORSAIR_DOCK.x, CORSAIR_DOCK.z);
              world.addChat(
                player,
                'Quest Started: The Corsair Curse! Question Arsen, Colin, Gnocci & Ithoi in Corsair Cove!',
                'milestone'
              );
            } else if (optId === 'sail') {
              const atCorsair = player.x < 140 && player.z > 920;
              const dest = atCorsair ? PORT_SARIM_DOCK : CORSAIR_DOCK;
              world.teleportPlayer(player, dest.plane, dest.x, dest.z);
              world.sendSfx(player, 'teleport', dest.x, dest.z);
              world.addChat(player, atCorsair ? 'Captain Tock sails you back to Port Sarim!' : 'Captain Tock sails you to Corsair Cove!');
            }
          },
        };
      }
      if (cc === 1) {
        const clueCount =
          (player.tutorialFlags.cc_arsen ? 1 : 0) +
          (player.tutorialFlags.cc_colin ? 1 : 0) +
          (player.tutorialFlags.cc_gnocci ? 1 : 0) +
          (player.tutorialFlags.cc_ithoi ? 1 : 0);
        if (clueCount >= 2) {
          return {
            ...base,
            lines: [
              'So there was NEVER any ogre curse! Ithoi the Navigator poisoned our food supply and faked his own sickness to steal our gold!',
              'Go confront Ithoi the Navigator in his beachside hut and stop him!',
            ],
            onContinue: () => {
              setStage(world, player, 'the_corsair_curse', 2);
              world.addChat(player, 'Confront and defeat Ithoi the Navigator in his beachside hut south of Corsair Cove!');
            },
          };
        }
        return {
          ...base,
          lines: [
            `Investigate my crew around Corsair Cove (Arsen, Colin, Gnocci, and Ithoi) to uncover the truth! (${clueCount}/4 clues)`,
          ],
          options: [
            { id: 'sail_back', label: 'Sail between Port Sarim & Corsair Cove.' },
            { id: 'ok', label: 'I will keep investigating.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'sail_back') {
              const atCorsair = player.x < 140 && player.z > 920;
              const dest = atCorsair ? PORT_SARIM_DOCK : CORSAIR_DOCK;
              world.teleportPlayer(player, dest.plane, dest.x, dest.z);
              world.sendSfx(player, 'teleport', dest.x, dest.z);
            }
          },
        };
      }
      if (cc === 3) {
        return {
          ...base,
          lines: [
            'Ithoi is beaten and my crew is already recovering! The Corsair Cove Resource Dungeon — full of Ogress Warriors & Shamans — is yours to explore anytime!',
          ],
          onContinue: () => completeQuest(world, player, 'the_corsair_curse'),
        };
      }
      return {
        ...base,
        lines: ['Ahoy, hero of Corsair Cove! Need a free charter between Corsair Cove and Port Sarim?'],
        options: [
          { id: 'sail', label: 'Yes please, set sail!' },
          { id: 'bye', label: 'Not right now.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'sail') {
            const atCorsair = player.x < 140 && player.z > 920;
            const dest = atCorsair ? PORT_SARIM_DOCK : CORSAIR_DOCK;
            world.teleportPlayer(player, dest.plane, dest.x, dest.z);
            world.sendSfx(player, 'teleport', dest.x, dest.z);
          }
        },
      };
    }

    case 'arsen':
    case 'colin':
    case 'gnocci': {
      const flag = npc.typeId === 'arsen' ? 'cc_arsen' : npc.typeId === 'colin' ? 'cc_colin' : 'cc_gnocci';
      const hint =
        npc.typeId === 'arsen'
          ? 'I returned the Ogre artefact days ago, yet the crew is STILL sick — it can\'t be the artefact!'
          : npc.typeId === 'colin'
            ? 'Through my telescope I saw Ithoi walking around completely healthy and cooking secretly at midnight!'
            : 'My clockwork doll didn\'t curse anyone — only the food Ithoi prepared made us sick!';
      return {
        ...base,
        lines: [hint],
        onContinue: () => {
          player.tutorialFlags[flag] = true;
          player.dirty = true;
          world.addChat(player, `Clue logged from ${npc.archetype.name}! Report to Captain Tock when ready.`);
        },
      };
    }

    case 'ithoi_the_navigator':
    case 'ithoi': {
      const cc = getStage(player, 'the_corsair_curse');
      if (cc === 1) {
        return {
          ...base,
          lines: ['*Cough cough!* Ohhh, the ogre curse is dreadful... wait, why is my driftwood fire burning so brightly? Never mind that!'],
          onContinue: () => {
            player.tutorialFlags.cc_ithoi = true;
            player.dirty = true;
            world.addChat(player, 'Suspicious! Ithoi has plenty of healthy food and fresh driftwood — tell Captain Tock!');
          },
        };
      }
      if (cc === 2) {
        return {
          ...base,
          lines: ['Curse you meddling adventurer! You\'ll never tell Captain Tock — prepare to face my magic!'],
          onContinue: () => {
            npc.combatTargetPlayerId = player.id;
            world.addChat(player, 'Ithoi the Navigator attacks! Defeat him to lift the Corsair Curse!', 'alert');
          },
        };
      }
      return { ...base, lines: ['*Glares bitterly from his beach hut.*'] };
    }

    // ========================================================================
    // QUEST 21: X MARKS THE SPOT (1 QP, 200 gp + 300 XP Antique Lamp!) — Veos
    // ========================================================================
    case 'veos': {
      const xmts = getStage(player, 'x_marks_the_spot');
      if (xmts === 0) {
        return {
          ...base,
          lines: [
            'Ahoy there, adventurer! I\'m Veos, captain of a ship bound for Great Kourend.',
            'Before I set sail from Port Sarim, I need someone sharp to follow a four-clue Treasure Scroll across Lumbridge and Draynor. Interested?',
          ],
          options: [
            { id: 'start_xmts', label: 'Sounds like a quick treasure hunt — I\'m in!' },
            { id: 'no', label: 'Not right now.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_xmts') {
              setStage(world, player, 'x_marks_the_spot', 1);
              giveItemSafe(world, player, 'treasure_scroll', 1);
              if (!ownsAnywhere(world, player, 'spade')) {
                giveItemSafe(world, player, 'spade', 1);
              }
              world.addChat(
                player,
                "Quest Started: X Marks the Spot! Dig with your Spade at: (1) Bob's Axes, (2) Lumbridge Castle Kitchen, (3) Draynor Jail, (4) Draynor Pig Pen!",
                'milestone'
              );
            }
          },
        };
      }
      if (xmts === 2 && world.countItem(player, 'ancient_casket') > 0) {
        return {
          ...base,
          lines: [
            'The Ancient Casket! Splendid treasure hunting, friend!',
            'Take 200 coins AND this Antique Lamp worth 300 XP in any skill you choose!',
          ],
          onContinue: () => {
            world.removeItem(player, 'ancient_casket', 1);
            world.removeItem(player, 'treasure_scroll', 1);
            world.removeItem(player, 'mysterious_orb', 1);
            giveItemSafe(world, player, 'antique_lamp_300', 1);
            completeQuest(world, player, 'x_marks_the_spot');
          },
        };
      }
      if (xmts === 1) {
        const step = getBitCounter(player, 'xmts_dig', 3);
        const hints = [
          "Clue 1: Dig outside Bob's Brilliant Axes in Lumbridge!",
          'Clue 2: Dig right outside Lumbridge Castle Kitchen!',
          'Clue 3: Dig south of Draynor Village Jail!',
          'Clue 4: Dig inside the Draynor Village Pig Pen to unearth the Ancient Casket!',
        ];
        return {
          ...base,
          lines: [hints[Math.min(3, step)], 'Meet me at Port Sarim Docks (or right here) once you have the Ancient Casket!'],
        };
      }
      return { ...base, lines: ['Fair winds to you, treasure hunter!'] };
    }

    // ========================================================================
    // QUEST 22: BELOW ICE MOUNTAIN (1 QP, 2,000 gp + Camdozaal + Flex Emote, 16 QP REQ!)
    // ========================================================================
    case 'willow': {
      const bim = getStage(player, 'below_ice_mountain');
      if (bim === 0) {
        if (player.questPoints < 16) {
          return {
            ...base,
            lines: [
              `Hey there! I'm putting together a crew to crack open the lost Ruins of Camdozaal beneath Ice Mountain.`,
              `I only recruit experienced adventurers with at least 16 Quest Points (you have ${player.questPoints} QP).`,
            ],
          };
        }
        return {
          ...base,
          lines: [
            'Perfect! You have the experience I need. Beneath Ice Mountain lies the ancient Imcando city of Camdozaal!',
            'Help me recruit my three specialists — Checkal (Barbarian Village), Burntof (Falador Rising Sun), and Marley (Varrock Square) — and we\'ll crack those doors open!',
          ],
          options: [
            { id: 'start_bim', label: 'Count me in — let\'s open Camdozaal!' },
            { id: 'no', label: 'Maybe later.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'start_bim') {
              setStage(world, player, 'below_ice_mountain', 1);
              world.addChat(
                player,
                'Quest Started: Below Ice Mountain! Recruit Checkal (Barbarian Village), Burntof (Rising Sun Inn), and Marley (Varrock Square)!',
                'milestone'
              );
            }
          },
        };
      }
      if (bim === 1) {
        const c = Boolean(player.tutorialFlags.bim_checkal);
        const b = Boolean(player.tutorialFlags.bim_burntof);
        const m = Boolean(player.tutorialFlags.bim_marley);
        if (c && b && m) {
          return {
            ...base,
            lines: [
              'Checkal, Burntof, and Marley are all in! The ancient seal beneath Ice Mountain is cracked open — watch out for the Ancient Guardian inside!',
            ],
            onContinue: () => {
              setStage(world, player, 'below_ice_mountain', 2);
              const boss = world.spawnNpc('ancient_guardian', player.plane, player.x + 2, player.z, {
                temporary: true,
                ownerPlayerId: player.id,
                despawnTicks: 240,
              });
              if (boss) boss.combatTargetPlayerId = player.id;
              world.addChat(player, 'The Ancient Guardian awakens! Defeat it to claim the Ruins of Camdozaal!', 'alert');
            },
          };
        }
        const need: string[] = [];
        if (!c) need.push('Checkal (Barbarian Village)');
        if (!b) need.push('Burntof (Falador Rising Sun Inn)');
        if (!m) need.push('Marley (Varrock Square)');
        return { ...base, lines: [`We still need to recruit: ${need.join(', ')}.`] };
      }
      if (bim === 2) {
        return {
          ...base,
          lines: ['Ready to face the Ancient Guardian and unlock the Ruins of Camdozaal?'],
          options: [
            { id: 'fight_guard', label: 'Summon & fight the Ancient Guardian!' },
            { id: 'wait', label: 'Let me prepare first.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'fight_guard') {
              const boss = world.spawnNpc('ancient_guardian', player.plane, player.x + 2, player.z, {
                temporary: true,
                ownerPlayerId: player.id,
                despawnTicks: 240,
              });
              if (boss) boss.combatTargetPlayerId = player.id;
            }
          },
        };
      }
      if (bim === 3) {
        return {
          ...base,
          lines: [
            'The Ancient Guardian is down and the Ruins of Camdozaal are open to all!',
            'Enjoy Barronite mining, Sacred Altar fishing, Chaos Golems, 2,000 coins, AND Checkal\'s Flex emote!',
          ],
          onContinue: () => {
            player.tutorialFlags.emote_flex = true;
            completeQuest(world, player, 'below_ice_mountain');
          },
        };
      }
      return { ...base, lines: ['Explore Camdozaal! Gather Barronite shards and forge a legendary Barronite mace!'] };
    }

    case 'checkal': {
      if (getStage(player, 'below_ice_mountain') === 1 && !player.tutorialFlags.bim_checkal) {
        return {
          ...base,
          lines: [
            'Hoo-hah! Willow wants the muscle? Show me you\'ve got the strength (10+ Strength or flex your resolve) and I\'m in!',
          ],
          options: [{ id: 'flex_join', label: 'Flex your muscles and recruit Checkal!' }],
          onOption: () => {
            world.sendDialogue(player, null);
            player.tutorialFlags.bim_checkal = true;
            player.dirty = true;
            world.playPlayerAnim(player, 'emote_cheer', 3);
            world.addChat(player, 'Checkal is impressed and agrees to join Willow\'s Camdozaal crew!');
          },
        };
      }
      return { ...base, lines: ['Keep flexing, friend!'] };
    }

    case 'burntof': {
      if (getStage(player, 'below_ice_mountain') === 1 && !player.tutorialFlags.bim_burntof) {
        return {
          ...base,
          lines: ['*Burp!* Willow wants me to crack a dwarven lock? Buy me a Beer or Asgarnian Ale and beat me at Rock-Paper-Scissors!'],
          options: [
            { id: 'offer_drink', label: 'Buy Burntof a drink & challenge him!' },
            { id: 'bye', label: 'Be right back.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'offer_drink') {
              const hasBeer = world.countItem(player, 'beer') > 0;
              const hasAle = world.countItem(player, 'asgarnian_ale') > 0;
              if (!hasBeer && !hasAle) {
                world.addChat(player, 'Bring Burntof a Beer or Asgarnian ale from the Rising Sun Inn bar!');
                return;
              }
              world.removeItem(player, hasAle ? 'asgarnian_ale' : 'beer', 1);
              world.sendInventory(player);
              player.tutorialFlags.bim_burntof = true;
              player.dirty = true;
              world.addChat(player, 'Burntof downs the drink, loses Rock-Paper-Scissors, and joins Willow\'s crew!');
            }
          },
        };
      }
      return { ...base, lines: ['Best ale in Falador right here!'] };
    }

    case 'marley': {
      if (getStage(player, 'below_ice_mountain') === 1 && !player.tutorialFlags.bim_marley) {
        return {
          ...base,
          lines: ['I\'m starving! Bring me a Cooked meat or Steak sandwich and I\'ll gladly help Willow open Camdozaal!'],
          options: [
            { id: 'feed_marley', label: 'Give Marley Cooked meat / Steak sandwich!' },
            { id: 'bye', label: 'Be right back.' },
          ],
          onOption: (optId) => {
            world.sendDialogue(player, null);
            if (optId === 'feed_marley') {
              const hasSand = world.countItem(player, 'steak_sandwich') > 0;
              const hasMeat = world.countItem(player, 'cooked_meat') > 0;
              if (!hasSand && !hasMeat) {
                world.addChat(player, 'Bring Marley a Cooked meat or Steak sandwich!');
                return;
              }
              world.removeItem(player, hasSand ? 'steak_sandwich' : 'cooked_meat', 1);
              world.sendInventory(player);
              player.tutorialFlags.bim_marley = true;
              player.dirty = true;
              world.addChat(player, 'Marley gobbles down the meal and agrees to join Willow\'s Camdozaal crew!');
            }
          },
        };
      }
      return { ...base, lines: ['Always hungry in Varrock Square!'] };
    }

    // ========================================================================
    // AGGIE'S DYES (REAL OSRS INGREDIENT BREWING + SKIN PASTE!)
    // ========================================================================
    case 'shop_aggie': {
      return {
        ...base,
        lines: [
          'What can an old Draynor witch brew for you today?',
          'Bring me 5 coins + 3 Redberries (Red), 2 Onions (Yellow), or 2 Woad leaves (Blue) — or Ashes + Redberries + Flour + Water for Skin Paste!',
        ],
        options: [
          { id: 'brew_red', label: 'Brew Red Dye (3 Redberries + 5 gp)' },
          { id: 'brew_yellow', label: 'Brew Yellow Dye (2 Onions + 5 gp)' },
          { id: 'brew_blue', label: 'Brew Blue Dye (2 Woad leaves + 5 gp)' },
          { id: 'brew_paste', label: 'Brew Skin Paste (Prince Ali Rescue)' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'brew_red') {
            if (world.countItem(player, 'redberries') < 3 || world.countItem(player, 'coins') < 5) {
              world.addChat(player, 'Aggie needs 3 Redberries (SE Varrock bushes) and 5 coins to brew Red dye.');
              return;
            }
            world.removeItem(player, 'redberries', 3);
            world.removeItem(player, 'coins', 5);
            giveItemSafe(world, player, 'red_dye', 1);
            world.addChat(player, 'Aggie brews a bottle of vibrant Red dye!');
          } else if (optId === 'brew_yellow') {
            if (world.countItem(player, 'onion') < 2 || world.countItem(player, 'coins') < 5) {
              world.addChat(player, 'Aggie needs 2 Onions (Fred\'s Farm / Rimmington) and 5 coins to brew Yellow dye.');
              return;
            }
            world.removeItem(player, 'onion', 2);
            world.removeItem(player, 'coins', 5);
            giveItemSafe(world, player, 'yellow_dye', 1);
            world.addChat(player, 'Aggie brews a bottle of bright Yellow dye!');
          } else if (optId === 'brew_blue') {
            if (world.countItem(player, 'woad_leaf') < 2 || world.countItem(player, 'coins') < 5) {
              world.addChat(player, 'Aggie needs 2 Woad leaves (from Wyson in Falador Park) and 5 coins to brew Blue dye.');
              return;
            }
            world.removeItem(player, 'woad_leaf', 2);
            world.removeItem(player, 'coins', 5);
            giveItemSafe(world, player, 'blue_dye', 1);
            world.addChat(player, 'Aggie brews a bottle of royal Blue dye!');
          } else if (optId === 'brew_paste') {
            if (
              world.countItem(player, 'ashes') < 1 ||
              world.countItem(player, 'redberries') < 1 ||
              world.countItem(player, 'pot_of_flour') < 1 ||
              world.countItem(player, 'bucket_of_water') < 1
            ) {
              world.addChat(player, 'Aggie needs Ashes, Redberries, a Pot of flour, and a Bucket of water to make Skin paste.');
              return;
            }
            world.removeItem(player, 'ashes', 1);
            world.removeItem(player, 'redberries', 1);
            world.removeItem(player, 'pot_of_flour', 1);
            world.removeItem(player, 'bucket_of_water', 1);
            giveItemSafe(world, player, 'pot', 1);
            giveItemSafe(world, player, 'bucket', 1);
            giveItemSafe(world, player, 'skin_paste', 1);
            world.addChat(player, 'Aggie mixes the ingredients into a jar of Skin paste!');
          }
        },
      };
    }

    // ========================================================================
    // WYSON THE GARDENER (WOAD LEAVES FOR BLUE DYE!)
    // ========================================================================
    case 'wyson_the_gardener': {
      return {
        ...base,
        lines: ['Lovely day in Falador Park! Looking for Woad leaves for Aggie\'s Blue dye? Offer me 20 coins for 2 leaves!'],
        options: [
          { id: 'buy_woad', label: 'Pay 20 coins for 2 Woad leaves!' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'buy_woad') {
            if (world.countItem(player, 'coins') < 20) {
              world.addChat(player, 'You need 20 coins for 2 Woad leaves.');
              return;
            }
            world.removeItem(player, 'coins', 20);
            giveItemSafe(world, player, 'woad_leaf', 2);
            world.addChat(player, 'Wyson hands you 2 fresh Woad leaves!');
          }
        },
      };
    }

    // ========================================================================
    // LUMBRIDGE COMBAT TUTORS (30-MINUTE FREE STARTER SUPPLIES!)
    // ========================================================================
    case 'harlan_melee_tutor':
    case 'melee_tutor': {
      return {
        ...base,
        lines: ['Greetings! I am Harlan, the Melee Combat Tutor. Need a free Training sword and shield?'],
        options: [
          { id: 'claim', label: 'Yes please, give me training gear!' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId !== 'claim') return;
          if (ownsAnywhere(world, player, 'training_sword') && ownsAnywhere(world, player, 'training_shield')) {
            world.addChat(player, 'You already own a Training sword and Training shield.');
            return;
          }
          if (!ownsAnywhere(world, player, 'training_sword')) giveItemSafe(world, player, 'training_sword', 1);
          if (!ownsAnywhere(world, player, 'training_shield')) giveItemSafe(world, player, 'training_shield', 1);
          world.addChat(player, 'Harlan equips you with a Training sword and Training shield!');
        },
      };
    }

    case 'nemarti_ranged_tutor':
    case 'ranged_tutor': {
      return {
        ...base,
        lines: ['Hello! I am Nemarti, the Ranged Combat Tutor. Need a free Training bow and 25 arrows?'],
        options: [
          { id: 'claim', label: 'Yes please, I need arrows!' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId !== 'claim') return;
          const key = `rng_${player.id}`;
          const readyAt = tutorCooldowns.get(key) ?? 0;
          if (Date.now() < readyAt) {
            world.addChat(player, 'You can only claim free Training arrows once every 30 minutes.');
            return;
          }
          if (ownsAnywhere(world, player, 'training_arrows')) {
            world.addChat(player, 'You already have Training arrows in your possession.');
            return;
          }
          tutorCooldowns.set(key, Date.now() + TUTOR_COOLDOWN_MS);
          if (!ownsAnywhere(world, player, 'training_bow')) giveItemSafe(world, player, 'training_bow', 1);
          giveItemSafe(world, player, 'training_arrows', 25);
          world.addChat(player, 'Nemarti gives you a Training bow and 25 Training arrows!');
        },
      };
    }

    case 'mikasi_magic_tutor':
    case 'magic_tutor': {
      return {
        ...base,
        lines: ['Greetings! I am Mikasi, the Magic Combat Tutor. Running low on starter runes?'],
        options: [
          { id: 'claim', label: 'Claim 30 Air runes & 30 Mind runes!' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId !== 'claim') return;
          const key = `mag_${player.id}`;
          const readyAt = tutorCooldowns.get(key) ?? 0;
          if (Date.now() < readyAt) {
            world.addChat(player, 'Mikasi can only give you free Air and Mind runes once every 30 minutes.');
            return;
          }
          if (ownsAnywhere(world, player, 'air_rune') || ownsAnywhere(world, player, 'mind_rune')) {
            world.addChat(player, 'Mikasi only gives free starter runes when you have no Air or Mind runes.');
            return;
          }
          tutorCooldowns.set(key, Date.now() + TUTOR_COOLDOWN_MS);
          giveItemSafe(world, player, 'air_rune', 30);
          giveItemSafe(world, player, 'mind_rune', 30);
          world.addChat(player, 'Mikasi hands you 30 Air runes and 30 Mind runes!');
        },
      };
    }

    // ========================================================================
    // CLASSIC UTILITY NPCs: DIANGO, BARFY BILL, GYPSY ARIS, MILLIE, BROTHER JERED, SALONS
    // ========================================================================
    case 'diango':
    case 'shop_diango': {
      return {
        ...base,
        lines: [
          'Howdy! Welcome to Diango\'s Toy Store in Draynor Market!',
          'Pick up a Chronicle (300 gp) and Teleport cards (150 gp) for instant teleports south of the Champions\' Guild!',
        ],
        options: [
          { id: 'shop', label: 'Open Diango\'s Toy Store!' },
          { id: 'bye', label: 'Maybe later.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'shop') openShop(world, player, 'diango_toys');
        },
      };
    }

    case 'barfy_bill': {
      return {
        ...base,
        lines: [
          'G\'day! I\'m Barfy Bill — master of the River Lum canoes!',
          'Chop any Canoe Tree along Lumbridge, Champions\' Guild, Barbarian Village, or Edgeville (12/27/42/57 Woodcutting)!',
        ],
        options: [
          { id: 'open_canoe', label: 'Build a Canoe right here at Lumbridge!' },
          { id: 'bye', label: 'Thanks Bill!' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'open_canoe') openCanoeInterface(world, player, 'lumbridge');
        },
      };
    }

    case 'gypsy_aris': {
      return {
        ...base,
        lines: [
          'Cross my palm with 1 silver coin, traveller, and gaze into the crystal ball...',
          'I see a dark shadow rising over Varrock: DELRITH! Remember the sacred banishing words: "Carlem Aber Camerinthum Purchai Gabindo"!',
        ],
        options: [
          { id: 'fortune', label: 'Pay 1 coin for the Demon Slayer vision!' },
          { id: 'bye', label: 'Spooky — goodbye.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'fortune') {
            if (world.countItem(player, 'coins') >= 1) {
              world.removeItem(player, 'coins', 1);
              world.sendInventory(player);
            }
            player.tutorialFlags.ds_gypsy_vision = true;
            player.dirty = true;
            world.addChat(
              player,
              'Gypsy Aris reveals the Demon Slayer incantation: "Carlem Aber Camerinthum Purchai Gabindo"! Seek Sir Prysin in Varrock Palace!',
              'milestone'
            );
          }
        },
      };
    }

    case 'millie_miller': {
      return {
        ...base,
        lines: [
          'Welcome to Mill Lane Mill! Pick Wheat in the golden field outside, climb to the top floor to fill the Hopper, pull the Hopper Controls, and collect flour in a Pot downstairs!',
        ],
      };
    }

    case 'brother_jered': {
      return {
        ...base,
        lines: [
          'Blessings of Saradomin upon you! Bring me an Unblessed silver symbol and I will bless it into a Holy Symbol (+8 Prayer)!',
        ],
        options: [
          { id: 'bless', label: 'Please bless my Unblessed symbol!' },
          { id: 'bye', label: 'Peace be with you.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'bless') {
            if (world.countItem(player, 'unblessed_symbol') < 1) {
              world.addChat(player, 'Craft a Silver bar with a Holy mould at a furnace and string it with a Ball of wool first.');
              return;
            }
            world.removeItem(player, 'unblessed_symbol', 1);
            giveItemSafe(world, player, 'holy_symbol', 1);
            world.sendSfx(player, 'pray_altar', player.x, player.z);
            world.addChat(player, 'Brother Jered blesses your silver symbol into a radiant Holy symbol (+8 Prayer bonus)!', 'milestone');
          }
        },
      };
    }

    case 'hairdresser': {
      return {
        ...base,
        lines: ['Welcome to Falador\'s finest Hair Salon! Fancy a brand new haircut or beard trim for 2,000 coins?'],
        options: [
          { id: 'open_hair', label: 'Yes! Open Hair Salon (2,000 gp)' },
          { id: 'bye', label: 'Not today.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'open_hair') openMakeoverSalon(world, player, 'hair');
        },
      };
    }

    case 'makeover_mage': {
      return {
        ...base,
        lines: ['Greetings! By arcane alchemy I can reshape your body type or skin tone for 3,000 gold coins!'],
        options: [
          { id: 'open_makeover', label: 'Yes! Open Makeover (3,000 gp)' },
          { id: 'bye', label: 'No thanks.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'open_makeover') openMakeoverSalon(world, player, 'makeover');
        },
      };
    }

    case 'ned': {
      const par = getStage(player, 'prince_ali_rescue');
      return {
        ...base,
        lines: [
          'Ahoy! I\'m Ned of Draynor Village. I weave sturdy Rope (15 gp or 4 Balls of Wool) and Woollen Wigs (3 Balls of Wool)!',
        ],
        options: [
          ...(par >= 1 ? [{ id: 'make_wig', label: 'Weave a Wig for Prince Ali (3 Balls of Wool)' }] : []),
          { id: 'buy_rope', label: 'Buy a Rope (15 coins)' },
          { id: 'bye', label: 'Farewell, Ned.' },
        ],
        onOption: (optId) => {
          world.sendDialogue(player, null);
          if (optId === 'make_wig') {
            if (world.countItem(player, 'ball_of_wool') < 3) {
              world.addChat(player, 'Ned needs 3 Balls of wool to weave a Wig.');
              return;
            }
            world.removeItem(player, 'ball_of_wool', 3);
            giveItemSafe(world, player, 'wig', 1);
            world.addChat(player, 'Ned weaves a fine Wig! Dye it with Yellow dye to make a Blonde wig.');
          } else if (optId === 'buy_rope') {
            if (world.countItem(player, 'coins') < 15) {
              world.addChat(player, 'You need 15 coins to buy a Rope from Ned.');
              return;
            }
            world.removeItem(player, 'coins', 15);
            giveItemSafe(world, player, 'rope', 1);
            world.addChat(player, 'Ned sells you a sturdy coil of Rope for 15 coins.');
          }
        },
      };
    }

    default:
      return null;
  }
}

// ============================================================================
// 6. OBJECT, ITEM-ON-OBJECT, ITEM-ON-ITEM, INV-USE, SPADE DIG & NPC KILL HOOKS
// ============================================================================

export function handleExpansionObjectInteract(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  action: string
): boolean {
  const tag = obj.questTag ?? '';
  const nameLower = obj.name.toLowerCase();
  const actLower = action.toLowerCase();

  // 1. Stronghold of Security Security Quiz Doors
  if (obj.modelId === 'stronghold_gate' || tag.startsWith('stronghold_gate')) {
    openStrongholdQuizDoor(world, player, obj);
    return true;
  }

  // 2. Stronghold of Security Reward Chests (Floors 1..4 — strictly scoped to Stronghold bounds so quest chests are NEVER hijacked!)
  if (
    (obj.category === 'stronghold_chest' && obj.x >= 820 && obj.z <= 245) ||
    tag.startsWith('stronghold_chest') ||
    nameLower.includes('gift of peace') ||
    nameLower.includes('grain of plenty') ||
    nameLower.includes('box of health') ||
    nameLower.includes('cradle of life')
  ) {
    const floor: 1 | 2 | 3 | 4 =
      tag.includes('f4') || tag.endsWith('_4') || nameLower.includes('cradle')
        ? 4
        : tag.includes('f3') || tag.endsWith('_3') || nameLower.includes('box of health')
          ? 3
          : tag.includes('f2') || tag.endsWith('_2') || nameLower.includes('grain of plenty')
            ? 2
            : 1;
    handleStrongholdRewardChest(world, player, floor);
    return true;
  }

  // 2b. Dragon Slayer I — Melzar's Maze Map Piece Chests (Basement & P2!)
  if (tag === 'melzars_map_chest' || tag === 'dragon_slayer_melzar_chest') {
    const ds = getStage(player, 'dragon_slayer');
    if (ds < 2) {
      world.addChat(player, 'The ancient chest is sealed tight. Speak to the Guildmaster and Oziach about Dragon Slayer first!');
      return true;
    }
    if (ownsAnywhere(world, player, 'crandor_map_melzar') || ownsAnywhere(world, player, 'crandor_map')) {
      world.addChat(player, "You have already recovered Melzar's piece of the Crandor map.");
      return true;
    }
    giveItemSafe(world, player, 'crandor_map_melzar', 1);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'door_open', obj.x, obj.z);
    world.addChat(player, "You unlock Melzar's chest and recover the Melzar Crandor map piece!", 'milestone');
    return true;
  }

  // 2c. Shield of Arrav — Phoenix Vault Chest (Left Half) & Black Arm Cupboard (Right Half)!
  if (tag === 'phoenix_shield_chest') {
    const soa = getStage(player, 'shield_of_arrav');
    if (soa < 1) {
      world.addChat(player, 'A heavily guarded Phoenix Gang vault chest. Read the Shield of Arrav book in Varrock Palace Library first!');
      return true;
    }
    if (ownsAnywhere(world, player, 'arrav_shield_left') || ownsAnywhere(world, player, 'arrav_certificate')) {
      world.addChat(player, 'You already have the Phoenix Left Half of the Shield of Arrav.');
      return true;
    }
    giveItemSafe(world, player, 'arrav_shield_left', 1);
    if (soa === 1) setStage(world, player, 'shield_of_arrav', 2);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.addChat(player, 'You claim the Left Half of the Shield of Arrav from the Phoenix Vault Chest! Bring it to Curator Haig Halen!', 'milestone');
    return true;
  }
  if (tag === 'black_arm_shield_cupboard') {
    const soa = getStage(player, 'shield_of_arrav');
    if (soa < 1) {
      world.addChat(player, 'A locked Black Arm Gang cupboard. Speak to Reldo or Katrine about Shield of Arrav first!');
      return true;
    }
    if (ownsAnywhere(world, player, 'arrav_shield_right') || ownsAnywhere(world, player, 'arrav_certificate')) {
      world.addChat(player, 'You already have the Black Arm Right Half of the Shield of Arrav.');
      return true;
    }
    giveItemSafe(world, player, 'arrav_shield_right', 1);
    if (soa === 1) setStage(world, player, 'shield_of_arrav', 2);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.addChat(player, 'You search the Black Arm Cupboard and claim the Right Half of the Shield of Arrav! Bring it to Curator Haig Halen!', 'milestone');
    return true;
  }

  // 2d. Pirate's Treasure — Luthas's Banana Crate (Fill / Search) & Wydin's Port Sarim Backroom Crate (MUST precede generic "banana" crop-pick!)
  if (tag === 'luthas_crate' || tag === 'luthas_banana_crate') {
    const packed = getBitCounter(player, 'luthas_bananas', 4);
    if (actLower === 'search') {
      world.addChat(
        player,
        `The shipping crate contains ${packed}/10 bananas${player.tutorialFlags.pt_rum_in_crate ? ' (with a bottle of Karamjan rum hidden underneath!)' : '.'}`
      );
      return true;
    }
    let changed = false;
    if (
      !player.tutorialFlags.pt_rum_in_crate &&
      world.countItem(player, 'karamjan_rum', { includeNoted: false }) > 0
    ) {
      world.removeItem(player, 'karamjan_rum', 1, { noted: false });
      player.tutorialFlags.pt_rum_in_crate = true;
      player.dirty = true;
      changed = true;
    }
    const need = Math.max(0, 10 - packed);
    const haveBananas = world.countItem(player, 'banana', { includeNoted: false });
    const add = Math.min(need, haveBananas);
    if (add > 0) {
      world.removeItem(player, 'banana', add, { noted: false });
      setBitCounter(player, 'luthas_bananas', packed + add, 4);
      changed = true;
    }
    if (changed) {
      world.sendInventory(player);
      world.playPlayerAnim(player, 'open_interact', 2);
      const nowPacked = packed + add;
      world.addChat(
        player,
        nowPacked >= 10
          ? `The crate is full (10/10 bananas${player.tutorialFlags.pt_rum_in_crate ? ' + hidden Karamjan rum' : ''})! Speak to Luthas to ship it to Port Sarim!`
          : `You pack the shipping crate (${nowPacked}/10 bananas${player.tutorialFlags.pt_rum_in_crate ? ' + hidden Karamjan rum' : ''}).`
      );
    } else if (packed >= 10) {
      world.addChat(player, 'The crate is already full (10/10 bananas). Speak to Luthas to ship it!');
    } else {
      world.addChat(player, `The crate holds ${packed}/10 bananas. Pick bananas from the plantation or use Karamjan rum on it!`);
    }
    return true;
  }
  if (tag === 'pirates_treasure_crate') {
    if (player.tutorialFlags.pt_rum_at_wydin) {
      if (player.equipment.body?.itemId !== 'white_apron') {
        world.addChat(player, 'Wydin warns you: "Hey! Only employees wearing a White Apron may search my backroom crates!"');
        return true;
      }
      delete player.tutorialFlags.pt_rum_at_wydin;
      player.dirty = true;
      giveItemSafe(world, player, 'karamjan_rum', 1);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, 'You rummage beneath the bananas and recover your smuggled bottle of Karamjan rum! Bring it to Redbeard Frank!', 'milestone');
      return true;
    }
    world.addChat(player, 'Just crates of Musa Point bananas. Pack Karamjan rum into Luthas\'s crate on Karamja first!');
    return true;
  }

  // 2e. Wilderness Obelisks (ALL 6 Ancient Sites: Lvl 13, 27C, 27E, 35, 44, 50!)
  if (tag.startsWith('obelisk_')) {
    if (isPlayerTeleblocked(world, player)) {
      world.addChat(player, 'A magical Tele Block prevents you from activating the ancient obelisk!', 'alert');
      return true;
    }
    const others = WILDERNESS_OBELISK_CENTERS.filter((o) => o.id !== tag);
    const dest = others[Math.floor(Math.random() * others.length)] ?? WILDERNESS_OBELISK_CENTERS[0];
    world.playPlayerAnim(player, 'teleport_cast', 3);
    world.sendSfx(player, 'teleport', obj.x, obj.z);
    world.teleportPlayer(player, 0, dest.x, dest.z);
    world.addChat(
      player,
      `Ancient Wilderness magic surges through the obelisk — you teleport to the Level ${dest.wildyLevel} Wilderness Obelisk!`,
      'milestone'
    );
    world.savePlayerDirty(player);
    return true;
  }

  // 2f. Wilderness Lava Maze Muddy Chest (`questTag: 'muddy_chest'`)
  if (tag === 'muddy_chest') {
    const hasDusty = world.countItem(player, 'dusty_key', { includeNoted: false }) > 0;
    const hasBrass = world.countItem(player, 'brass_key', { includeNoted: false }) > 0;
    const now = Date.now();
    const readyAt = muddyChestCooldowns.get(player.id) ?? 0;
    if (hasDusty) {
      world.removeItem(player, 'dusty_key', 1, { noted: false });
    } else if (hasBrass) {
      world.removeItem(player, 'brass_key', 1, { noted: false });
    } else if (now < readyAt) {
      const secsLeft = Math.max(1, Math.ceil((readyAt - now) / 1000));
      world.addChat(player, `The Muddy Chest is still resetting (${secsLeft}s remaining, or unlock instantly with a Brass/Dusty key).`);
      return true;
    } else {
      muddyChestCooldowns.set(player.id, now + MUDDY_CHEST_COOLDOWN_MS);
    }
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'door_open', obj.x, obj.z);
    giveItemSafe(world, player, 'uncut_ruby', 1);
    giveItemSafe(world, player, 'mithril_bar', 1);
    giveItemSafe(world, player, 'law_rune', 2);
    giveItemSafe(world, player, 'death_rune', 2);
    giveItemSafe(world, player, 'chaos_rune', 10);
    giveItemSafe(world, player, 'anchovy_pizza', 1);
    giveItemSafe(world, player, 'coins', 50);
    world.addChat(
      player,
      'You unlock the Muddy Chest and claim an Uncut ruby, Mithril bar, Law/Death/Chaos runes, Anchovy pizza & 50 coins!',
      'milestone'
    );
    world.savePlayerDirty(player);
    return true;
  }

  // 3. River Lum Canoe Stations
  if (obj.modelId === 'canoe_station' || tag.startsWith('canoe_')) {
    const stationId = tag.startsWith('canoe_')
      ? tag.slice(6)
      : nameLower.includes('edgeville')
        ? 'edgeville'
        : nameLower.includes('barbarian')
          ? 'barbarian_village'
          : nameLower.includes('champion')
            ? 'champions_guild'
            : obj.z > 740
              ? 'lumbridge'
              : obj.z > 640
                ? 'champions_guild'
                : obj.z > 555
                  ? 'barbarian_village'
                  : 'edgeville';
    openCanoeInterface(world, player, stationId);
    return true;
  }

  // 4. Pickable World Crops (Cabbage, Onion, Potato, Redberries, Cadava, Banana)
  if (actLower === 'pick' || actLower === 'search') {
    if (obj.modelId === 'cabbage_patch' || nameLower.includes('cabbage')) {
      const isDraynorManor =
        Math.abs(player.x - DRAYNOR_ANCHORS.manorFoyer.x) <= 35 &&
        Math.abs(player.z - DRAYNOR_ANCHORS.manorFoyer.z) <= 45;
      giveItemSafe(world, player, isDraynorManor ? 'draynor_cabbage' : 'cabbage', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, isDraynorManor ? 'You pick a strange Draynor Manor cabbage.' : 'You pick a fresh cabbage.');
      return true;
    }
    if (obj.modelId === 'onion_patch' || nameLower.includes('onion')) {
      giveItemSafe(world, player, 'onion', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, 'You pick an onion.');
      return true;
    }
    if (obj.modelId === 'potato_patch' || nameLower.includes('potato')) {
      giveItemSafe(world, player, 'potato', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, 'You dig up a fresh potato.');
      return true;
    }
    if (nameLower.includes('redberry')) {
      giveItemSafe(world, player, 'redberries', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, 'You pick some juicy redberries from the bush.');
      return true;
    }
    if (nameLower.includes('cadava')) {
      giveItemSafe(world, player, 'cadava_berries', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, 'You carefully pick some poisonous Cadava berries.');
      return true;
    }
    if (nameLower.includes('banana')) {
      giveItemSafe(world, player, 'banana', 1);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.addChat(player, 'You pick a ripe banana from the tree.');
      return true;
    }
  }

  // 5. Witch's Potion Cauldron
  if (tag === 'hetty_cauldron' || nameLower.includes("hetty's cauldron")) {
    if (getStage(player, 'witchs_potion') === 2) {
      completeQuest(world, player, 'witchs_potion');
    } else {
      world.addChat(player, 'The cauldron bubbles ominously. Speak to Hetty first.');
    }
    return true;
  }

  // 6. The Knight's Sword — Sir Vyvin's Cupboard
  if (tag === 'vyvin_cupboard' || (obj.modelId === 'cupboard_wood' && getStage(player, 'the_knights_sword') === 2)) {
    if (getStage(player, 'the_knights_sword') === 2 && !ownsAnywhere(world, player, 'sword_portrait')) {
      giveItemSafe(world, player, 'sword_portrait', 1);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, "You sneak Sir Vyvin's sword portrait out of the cupboard! Bring it to Thurgo on Mudskipper Point!");
      return true;
    }
  }

  // 7. Black Knights' Fortress — Secret Grill / Wall / Cauldron Hole (`bkf_cabbage_hole`!)
  if (tag === 'bkf_grill' || tag === 'bkf_secret_wall' || tag === 'bkf_cabbage_hole') {
    const bkf = getStage(player, 'black_knights_fortress');
    if (bkf === 1) {
      if (!isWearingBlackKnightDisguise(player)) {
        world.addChat(player, 'Equip a Bronze med helm and Iron chainbody to infiltrate without raising the alarm!');
        return true;
      }
      setStage(world, player, 'black_knights_fortress', 2);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(
        player,
        'Through the grill you overhear the Witch: "My invincibility potion is nearly ready — anything like a normal Cabbage would ruin it!" Now drop a normal Cabbage into the cauldron hole!',
        'milestone'
      );
      return true;
    }
    if (bkf === 2) {
      if (world.countItem(player, 'cabbage', { includeNoted: false }) > 0) {
        world.removeItem(player, 'cabbage', 1, { noted: false });
        world.sendInventory(player);
        setStage(world, player, 'black_knights_fortress', 3);
        world.playPlayerAnim(player, 'open_interact', 2);
        world.sendSfx(player, 'potion_mix', obj.x, obj.z);
        world.addChat(
          player,
          'SPLASH! You push a normal Cabbage through the hole straight into the Witch\'s cauldron, ruining the potion! Return to Sir Amik Varze!',
          'milestone'
        );
        return true;
      }
      world.addChat(player, 'Bring a normal Cabbage (not a Draynor Manor cabbage!) and drop it down the cauldron hole.');
      return true;
    }
  }

  // 8. Pirate's Treasure — Blue Moon Chest (`blue_moon_chest` / `pirates_treasure_chest`)
  if (tag === 'blue_moon_chest' || tag === 'pirates_treasure_chest') {
    if (getStage(player, 'pirates_treasure') === 2 && world.countItem(player, 'chest_key') > 0) {
      world.removeItem(player, 'chest_key', 1);
      giveItemSafe(world, player, 'pirate_message', 1);
      setStage(world, player, 'pirates_treasure', 3);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(
        player,
        'You unlock Hector\'s chest and find a Pirate message: "Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot."',
        'milestone'
      );
      return true;
    }
  }

  // 9. Shield of Arrav — Phoenix Weapon Store Crate (2 Crossbows!)
  if (tag === 'phoenix_weapon_crate') {
    if (getStage(player, 'shield_of_arrav') === 1 && ownsAnywhere(world, player, 'weapon_store_key')) {
      giveItemSafe(world, player, 'phoenix_crossbow', 2);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, 'You grab 2 Phoenix crossbows from the storeroom! Deliver them to Katrine!');
      return true;
    }
  }

  // 10. Ernest the Chicken — 6-Lever Basement Maze (ernest_lever_A..F + Draynor Manor P0 `manor_lever_a`!)
  if (tag.startsWith('ernest_lever_') || tag.startsWith('manor_lever_')) {
    const letter = tag.replace(/^(?:ernest|manor)_lever_/, '').toUpperCase() || 'A';
    const key = `ernest_lev_${letter}`;
    const nextDown = !player.tutorialFlags[key];
    player.tutorialFlags[key] = nextDown;
    player.dirty = true;
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'door_open', obj.x, obj.z);
    world.addChat(
      player,
      tag.startsWith('manor_lever_')
        ? `You pull Lever ${letter} ${nextDown ? 'down' : 'up'}. Hidden gears grind behind the Draynor Manor bookcase, echoing into the basement puzzle below!`
        : `You pull Lever ${letter} ${nextDown ? 'down' : 'up'}. Heavy gates clank in Draynor Manor Basement!`
    );
    // Check authentic final solved state or progress -> unlock oil can
    if (
      player.tutorialFlags.ernest_lev_D &&
      player.tutorialFlags.ernest_lev_F &&
      player.tutorialFlags.ernest_lev_C &&
      !player.tutorialFlags.ernest_lev_E
    ) {
      player.tutorialFlags.ernest_oil_unlocked = true;
      world.addChat(player, 'The oil-can chamber gate clicks open!', 'milestone');
    }
    return true;
  }

  return false;
}

export function handleExpansionItemOnObject(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  obj: WorldObjectDef
): boolean {
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;
  const itemId = stack.itemId;
  const tag = obj.questTag ?? '';

  // 1. Demon Slayer — Bucket of Water on Varrock Palace Drain Grate!
  if ((obj.modelId === 'drain_grate' || tag === 'varrock_drain') && itemId === 'bucket_of_water') {
    world.removeItem(player, 'bucket_of_water', 1, { slot, noted: false });
    giveItemSafe(world, player, 'bucket', 1);
    player.tutorialFlags.ds_drain_washed = true;
    player.dirty = true;
    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'water_fill', obj.x, obj.z);
    world.addChat(
      player,
      'You pour the water down the drain — Sir Prysin\'s key washes down into Varrock Sewers directly below!',
      'milestone'
    );
    // Give / drop key cleanly so sewer pickup works seamlessly
    giveItemSafe(world, player, 'silverlight_key_prysin', 1);
    return true;
  }

  // 2. Black Knights' Fortress — Normal Cabbage on Cauldron Hole!
  if (tag === 'bkf_hole' || tag === 'bkf_cauldron' || tag === 'bkf_cabbage_hole') {
    if (itemId === 'draynor_cabbage') {
      world.addChat(player, 'Wait — this is a Draynor Manor cabbage! The Witch\'s potion can ONLY be sabotaged by a normal cabbage!');
      return true;
    }
    if (itemId === 'cabbage' && getStage(player, 'black_knights_fortress') === 2) {
      world.removeItem(player, 'cabbage', 1, { slot, noted: false });
      world.sendInventory(player);
      setStage(world, player, 'black_knights_fortress', 3);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.sendSfx(player, 'potion_mix', obj.x, obj.z);
      world.addChat(
        player,
        'SPLASH! The cabbage plunges straight into the cauldron and ruins the Black Knights\' invincibility potion! Return to Sir Amik Varze!',
        'milestone'
      );
      return true;
    }
  }

  // 3. Pirate's Treasure — Hide Karamjan Rum or Bananas in Luthas's Crate!
  if (tag === 'luthas_crate' || tag === 'luthas_banana_crate') {
    if (itemId === 'karamjan_rum') {
      world.removeItem(player, 'karamjan_rum', 1, { slot, noted: false });
      world.sendInventory(player);
      player.tutorialFlags.pt_rum_in_crate = true;
      player.dirty = true;
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, 'You stash the Karamjan rum carefully inside Luthas\'s shipping crate!');
      return true;
    }
    if (itemId === 'banana') {
      const packed = getBitCounter(player, 'luthas_bananas', 4);
      if (packed >= 10) {
        world.addChat(player, 'The crate is already full (10/10 bananas). Speak to Luthas to ship it!');
        return true;
      }
      world.removeItem(player, 'banana', 1, { slot, noted: false });
      world.sendInventory(player);
      setBitCounter(player, 'luthas_bananas', packed + 1, 4);
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, `You pack a banana into the crate (${packed + 1}/10).`);
      return true;
    }
  }

  // 4. Water Filling on ANY Fountain, Well, Sink or Waterpump (Bucket, Jug, Bowl, Vial!)
  const isWaterSource =
    obj.category === 'fountain' ||
    obj.modelId.includes('well') ||
    obj.modelId.includes('sink') ||
    obj.name.toLowerCase().includes('well') ||
    obj.name.toLowerCase().includes('sink') ||
    obj.name.toLowerCase().includes('fountain');
  if (isWaterSource) {
    const WATER_FILL_MAP: Record<string, string> = {
      bucket: 'bucket_of_water',
      jug: 'jug_of_water',
      bowl: 'bowl_of_water',
      vial: 'vial_of_water',
    };
    const filled = WATER_FILL_MAP[itemId];
    if (filled) {
      const count = world.countItem(player, itemId, { includeNoted: false });
      world.removeItem(player, itemId, count, { noted: false });
      giveItemSafe(world, player, filled, count);
      world.playPlayerAnim(player, 'cook', 2);
      world.sendSfx(player, 'water_fill', obj.x, obj.z);
      world.addChat(player, `You fill ${count} ${itemId}${count > 1 ? 's' : ''} with fresh water.`);
      return true;
    }
  }

  // 5. Runecrafting Tiara Infusion (Silver Tiara + Matching Talisman at Altar -> Elemental Tiara!)
  if (obj.category === 'runecraft_altar' && itemId === 'silver_tiara') {
    const altarId = obj.resourceType ?? 'air';
    const TIARA_MAP: Record<string, { talisman: string; tiara: string; xp: number }> = {
      air: { talisman: 'air_talisman', tiara: 'air_tiara', xp: 25.0 },
      mind: { talisman: 'mind_talisman', tiara: 'mind_tiara', xp: 27.5 },
      water: { talisman: 'water_talisman', tiara: 'water_tiara', xp: 30.0 },
      earth: { talisman: 'earth_talisman', tiara: 'earth_tiara', xp: 32.5 },
      fire: { talisman: 'fire_talisman', tiara: 'fire_tiara', xp: 35.0 },
      body: { talisman: 'body_talisman', tiara: 'body_tiara', xp: 37.5 },
    };
    const info = TIARA_MAP[altarId];
    if (info && world.countItem(player, info.talisman) > 0) {
      world.removeItem(player, 'silver_tiara', 1, { slot, noted: false });
      world.removeItem(player, info.talisman, 1);
      giveItemSafe(world, player, info.tiara, 1);
      world.grantXp(player, 'runecrafting', info.xp);
      world.playPlayerAnim(player, 'pray', 2);
      world.sendSfx(player, 'runecraft_bind', obj.x, obj.z);
      world.addChat(player, `You bind the power of the ${altarId} altar into a gleaming ${altarId} tiara! (+${info.xp} RC XP)`, 'milestone');
      return true;
    }
  }

  // 6. Deliberate Meat Burning (Witch's Potion!) — Cooked meat on Range or Fire -> Burnt meat!
  if ((obj.category === 'range' || obj.category === 'campfire' || obj.id >= 50000) && itemId === 'cooked_meat') {
    world.removeItem(player, 'cooked_meat', 1, { slot, noted: false });
    giveItemSafe(world, player, 'burnt_meat', 1);
    world.playPlayerAnim(player, 'cook', 2);
    world.addChat(player, 'You deliberately burn the cooked meat to a crisp.');
    return true;
  }

  return false;
}

export function handleExpansionItemOnItem(
  world: WorldHost,
  player: ServerPlayer,
  fromSlot: number,
  toSlot: number
): boolean {
  if (!isValidSlot(fromSlot, INVENTORY_SIZE) || !isValidSlot(toSlot, INVENTORY_SIZE) || fromSlot === toSlot) {
    return false;
  }
  const a = player.inventory[fromSlot];
  const b = player.inventory[toSlot];
  if (!a || !b || a.noted || b.noted) return false;

  const pair = (x: string, y: string): boolean =>
    (a.itemId === x && b.itemId === y) || (a.itemId === y && b.itemId === x);

  // 1. Skull Sceptre 4-Piece Assembly & Recharging
  if (pair('right_skull_half', 'left_skull_half')) {
    world.removeItem(player, 'right_skull_half', 1);
    world.removeItem(player, 'left_skull_half', 1);
    giveItemSafe(world, player, 'strange_skull', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You fit the two skull halves together to make a Strange skull!');
    return true;
  }
  if (pair('top_of_sceptre', 'bottom_of_sceptre')) {
    world.removeItem(player, 'top_of_sceptre', 1);
    world.removeItem(player, 'bottom_of_sceptre', 1);
    giveItemSafe(world, player, 'runed_sceptre', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You join the two pieces to make a Runed sceptre!');
    return true;
  }
  if (pair('strange_skull', 'runed_sceptre')) {
    world.removeItem(player, 'strange_skull', 1);
    world.removeItem(player, 'runed_sceptre', 1);
    giveItemSafe(world, player, 'skull_sceptre', 1);
    setSkullSceptreCharges(player, 5);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(player, 'You assemble the legendary Skull sceptre (5 Barbarian Village teleports)!', 'milestone');
    return true;
  }

  // 2. Barronite Mace Assembly (Camdozaal!)
  if (
    (pair('barronite_head', 'barronite_handle') ||
      pair('barronite_head', 'barronite_guard') ||
      pair('barronite_handle', 'barronite_guard')) &&
    world.countItem(player, 'barronite_head') > 0 &&
    world.countItem(player, 'barronite_handle') > 0 &&
    world.countItem(player, 'barronite_guard') > 0
  ) {
    world.removeItem(player, 'barronite_head', 1);
    world.removeItem(player, 'barronite_handle', 1);
    world.removeItem(player, 'barronite_guard', 1);
    giveItemSafe(world, player, 'barronite_mace', 1);
    world.playPlayerAnim(player, 'smith', 3);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(player, 'You forge all three Imcando relics into a powerful Barronite mace!', 'milestone');
    return true;
  }

  // 3. Diango's Chronicle Charging (Teleport cards + Chronicle, up to 1,000 charges!)
  if (pair('chronicle', 'teleport_card')) {
    const cur = getChronicleCharges(player);
    const room = 1000 - cur;
    if (room <= 0) {
      world.addChat(player, 'Your Chronicle is already at maximum capacity (1,000 charges).');
      return true;
    }
    const cards = world.countItem(player, 'teleport_card');
    const add = Math.min(room, cards);
    world.removeItem(player, 'teleport_card', add);
    setChronicleCharges(player, cur + add);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, `You charge your Chronicle with ${add} Teleport card(s) (total: ${cur + add}/1,000 charges).`);
    return true;
  }

  // 4. Secondary Dye Mixing (Orange, Green, Purple), Prince Ali Blonde Wig & Cape Dyeing
  if (pair('blue_dye', 'yellow_dye')) {
    world.removeItem(player, 'blue_dye', 1);
    world.removeItem(player, 'yellow_dye', 1);
    giveItemSafe(world, player, 'green_dye', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the blue and yellow dyes to make Green dye.');
    return true;
  }
  if (pair('red_dye', 'blue_dye')) {
    world.removeItem(player, 'red_dye', 1);
    world.removeItem(player, 'blue_dye', 1);
    giveItemSafe(world, player, 'purple_dye', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the red and blue dyes to make Purple dye.');
    return true;
  }
  if (pair('yellow_dye', 'wig')) {
    world.removeItem(player, 'yellow_dye', 1);
    world.removeItem(player, 'wig', 1);
    giveItemSafe(world, player, 'blonde_wig', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You dye the woollen wig bright blonde for Prince Ali\'s disguise!');
    return true;
  }
  const DYE_TO_CAPE: Record<string, string> = {
    red_dye: 'red_cape',
    blue_dye: 'blue_cape',
    green_dye: 'green_cape',
    yellow_dye: 'yellow_cape',
    orange_dye: 'orange_cape',
    purple_dye: 'purple_cape',
  };
  const CAPE_IDS = new Set(['red_cape', 'blue_cape', 'black_cape', 'green_cape', 'yellow_cape', 'orange_cape', 'purple_cape']);
  if ((DYE_TO_CAPE[a.itemId] && CAPE_IDS.has(b.itemId)) || (DYE_TO_CAPE[b.itemId] && CAPE_IDS.has(a.itemId))) {
    const dyeId = DYE_TO_CAPE[a.itemId] ? a.itemId : b.itemId;
    const capeId = dyeId === a.itemId ? b.itemId : a.itemId;
    world.removeItem(player, dyeId, 1);
    world.removeItem(player, capeId, 1);
    giveItemSafe(world, player, DYE_TO_CAPE[dyeId], 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, `You dye the cape into a ${DYE_TO_CAPE[dyeId].replace('_', ' ')}!`);
    return true;
  }

  // 5. Soft Clay (Clay + Bucket/Jug/Bowl of water)
  for (const [waterId, emptyId] of [
    ['bucket_of_water', 'bucket'],
    ['jug_of_water', 'jug'],
    ['bowl_of_water', 'bowl'],
  ] as const) {
    if (pair('clay', waterId)) {
      world.removeItem(player, 'clay', 1);
      world.removeItem(player, waterId, 1);
      giveItemSafe(world, player, 'soft_clay', 1);
      giveItemSafe(world, player, emptyId, 1);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.addChat(player, 'You mix the clay and water into Soft clay.');
      return true;
    }
  }

  // 6. Amulet & Silver Symbol Stringing (+4 Crafting XP!)
  if (a.itemId === 'ball_of_wool' || b.itemId === 'ball_of_wool') {
    const unstrung = a.itemId === 'ball_of_wool' ? b.itemId : a.itemId;
    const strung = F2P_AMULET_STRING_MAP[unstrung];
    if (strung) {
      world.removeItem(player, 'ball_of_wool', 1);
      world.removeItem(player, unstrung, 1);
      giveItemSafe(world, player, strung, 1);
      world.grantXp(player, 'crafting', 4.0);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.addChat(player, `You string the ${unstrung.replace(/_/g, ' ')} with wool.`);
      return true;
    }
  }

  // 7. Studded Leather Crafting (Steel studs + Leather body/chaps)
  if (pair('steel_studs', 'leather_body')) {
    if (player.skills.crafting.boostedLevel < 41) {
      world.addChat(player, 'You need level 41 Crafting to make a Studded body.');
      return true;
    }
    world.removeItem(player, 'steel_studs', 1);
    world.removeItem(player, 'leather_body', 1);
    giveItemSafe(world, player, 'studded_body', 1);
    world.grantXp(player, 'crafting', 40.0);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You reinforce the leather body with steel studs!');
    return true;
  }
  if (pair('steel_studs', 'leather_chaps')) {
    if (player.skills.crafting.boostedLevel < 44) {
      world.addChat(player, 'You need level 44 Crafting to make Studded chaps.');
      return true;
    }
    world.removeItem(player, 'steel_studs', 1);
    world.removeItem(player, 'leather_chaps', 1);
    giveItemSafe(world, player, 'studded_chaps', 1);
    world.grantXp(player, 'crafting', 42.0);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You reinforce the leather chaps with steel studs!');
    return true;
  }

  // 8. Cooking Prep Recipes (Pies, Pizzas, Cakes, Wine, Stew, Dough w/ Jug of Water!)
  if (pair('pot_of_flour', 'jug_of_water')) {
    world.sendDialogue(player, {
      npcName: 'Make Dough',
      lines: ['What type of dough would you like to mix from Flour and Water?'],
      options: [
        { id: 'bread_dough', label: 'Bread dough (Lvl 1)' },
        { id: 'pastry_dough', label: 'Pastry dough — for Pies (Lvl 1)' },
        { id: 'pizza_base', label: 'Pizza base — for Pizzas (Lvl 1)' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (world.countItem(player, 'pot_of_flour') < 1 || world.countItem(player, 'jug_of_water') < 1) return;
        world.removeItem(player, 'pot_of_flour', 1);
        world.removeItem(player, 'jug_of_water', 1);
        giveItemSafe(world, player, optId, 1);
        giveItemSafe(world, player, 'pot', 1);
        giveItemSafe(world, player, 'jug', 1);
        world.playPlayerAnim(player, 'fletch_craft', 2);
        world.addChat(player, `You mix the flour and water into ${optId.replace('_', ' ')}.`);
      },
    });
    return true;
  }
  if (pair('pie_dish', 'pastry_dough')) {
    world.removeItem(player, 'pie_dish', 1);
    world.removeItem(player, 'pastry_dough', 1);
    giveItemSafe(world, player, 'pie_shell', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You press the pastry dough neatly into the pie dish.');
    return true;
  }
  if (pair('pie_shell', 'redberries')) {
    world.removeItem(player, 'pie_shell', 1);
    world.removeItem(player, 'redberries', 1);
    giveItemSafe(world, player, 'uncooked_berry_pie', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You fill the pie shell with Redberries. Bake it on a range!');
    return true;
  }
  if (pair('pie_shell', 'cooked_meat')) {
    world.removeItem(player, 'pie_shell', 1);
    world.removeItem(player, 'cooked_meat', 1);
    giveItemSafe(world, player, 'uncooked_meat_pie', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You fill the pie shell with cooked meat. Bake it on a range!');
    return true;
  }
  if (pair('pie_shell', 'cooking_apple')) {
    world.removeItem(player, 'pie_shell', 1);
    world.removeItem(player, 'cooking_apple', 1);
    giveItemSafe(world, player, 'uncooked_apple_pie', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You fill the pie shell with cooking apples. Bake it on a range!');
    return true;
  }
  if (pair('pizza_base', 'tomato')) {
    world.removeItem(player, 'pizza_base', 1);
    world.removeItem(player, 'tomato', 1);
    giveItemSafe(world, player, 'incomplete_pizza', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You spread tomato sauce onto the pizza base.');
    return true;
  }
  if (pair('incomplete_pizza', 'cheese')) {
    world.removeItem(player, 'incomplete_pizza', 1);
    world.removeItem(player, 'cheese', 1);
    giveItemSafe(world, player, 'uncooked_pizza', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You sprinkle cheese onto the pizza. Bake it on a range!');
    return true;
  }
  if (pair('plain_pizza', 'cooked_meat')) {
    if (player.skills.cooking.boostedLevel < 45) {
      world.addChat(player, 'You need level 45 Cooking to make a Meat pizza.');
      return true;
    }
    world.removeItem(player, 'plain_pizza', 1);
    world.removeItem(player, 'cooked_meat', 1);
    giveItemSafe(world, player, 'meat_pizza', 1);
    world.grantXp(player, 'cooking', 26.0);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You add cooked meat to make a Meat pizza!');
    return true;
  }
  if (pair('plain_pizza', 'anchovies')) {
    if (player.skills.cooking.boostedLevel < 55) {
      world.addChat(player, 'You need level 55 Cooking to make an Anchovy pizza.');
      return true;
    }
    world.removeItem(player, 'plain_pizza', 1);
    world.removeItem(player, 'anchovies', 1);
    giveItemSafe(world, player, 'anchovy_pizza', 1);
    world.grantXp(player, 'cooking', 39.0);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You add anchovies to make an Anchovy pizza!');
    return true;
  }
  if (pair('cake', 'chocolate_bar') || pair('cake', 'chocolate_dust')) {
    if (player.skills.cooking.boostedLevel < 50) {
      world.addChat(player, 'You need level 50 Cooking to make a Chocolate cake.');
      return true;
    }
    const choc = a.itemId === 'cake' ? b.itemId : a.itemId;
    world.removeItem(player, 'cake', 1);
    world.removeItem(player, choc, 1);
    giveItemSafe(world, player, 'chocolate_cake', 1);
    world.grantXp(player, 'cooking', 30.0);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You frost the cake with rich chocolate!');
    return true;
  }
  if (pair('grapes', 'jug_of_water')) {
    if (player.skills.cooking.boostedLevel < 35) {
      world.addChat(player, 'You need level 35 Cooking to make a Jug of wine.');
      return true;
    }
    world.removeItem(player, 'grapes', 1);
    world.removeItem(player, 'jug_of_water', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    const badChance = Math.max(0, (68 - player.skills.cooking.boostedLevel) / 100);
    if (Math.random() < badChance) {
      giveItemSafe(world, player, 'jug_of_bad_wine', 1);
      world.addChat(player, 'Oh dear, the grapes fermented into a Jug of bad wine.');
    } else {
      giveItemSafe(world, player, 'jug_of_wine', 1);
      world.grantXp(player, 'cooking', 200.0);
      world.addChat(player, 'You ferment the grapes into a fine Jug of wine! (+200 Cooking XP)');
    }
    return true;
  }
  if ((pair('bowl_of_water', 'potato') || pair('bowl_of_water', 'cooked_meat')) && world.countItem(player, 'potato') > 0 && world.countItem(player, 'cooked_meat') > 0) {
    world.removeItem(player, 'bowl_of_water', 1);
    world.removeItem(player, 'potato', 1);
    world.removeItem(player, 'cooked_meat', 1);
    giveItemSafe(world, player, 'uncooked_stew', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You combine potato and cooked meat in water to make an Uncooked stew!');
    return true;
  }
  if (
    pair('cake_tin', 'egg') &&
    world.countItem(player, 'bucket_of_milk') > 0 &&
    world.countItem(player, 'pot_of_flour') > 0
  ) {
    world.removeItem(player, 'cake_tin', 1);
    world.removeItem(player, 'egg', 1);
    world.removeItem(player, 'bucket_of_milk', 1);
    world.removeItem(player, 'pot_of_flour', 1);
    giveItemSafe(world, player, 'bucket', 1);
    giveItemSafe(world, player, 'pot', 1);
    giveItemSafe(world, player, 'uncooked_cake', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the egg, milk, and flour in the cake tin! Bake it on a range!');
    return true;
  }

  return false;
}

export function handleExpansionInvUse(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  action: string
): boolean {
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;

  if (stack.itemId === 'antique_lamp_300' && (action === 'Search' || action === 'Rub')) {
    return openAntiqueLampDialogue(world, player, slot);
  }
  if (stack.itemId === 'chronicle' && (action === 'Search' || action === 'Teleport')) {
    return useChronicleTeleport(world, player);
  }
  if ((stack.itemId === 'skull_sceptre' || stack.itemId === 'skull_sceptre_i') && (action === 'Search' || action === 'Invoke')) {
    return useSkullSceptreTeleport(world, player, stack.itemId, slot);
  }
  if (stack.itemId === 'treasure_scroll' && action === 'Search') {
    const step = getBitCounter(player, 'xmts_dig', 3);
    const hints = [
      "Clue 1/4: Dig outside Bob's Brilliant Axes in Lumbridge.",
      'Clue 2/4: Dig right behind Lumbridge Castle Kitchen.',
      'Clue 3/4: Dig south of Draynor Village Jail.',
      'Clue 4/4: Dig inside the Draynor Village Pig Pen!',
    ];
    world.addChat(player, `[X Marks the Spot] ${hints[Math.min(3, step)]}`, 'game');
    return true;
  }
  if (stack.itemId === 'pirate_message' && action === 'Search') {
    world.addChat(player, '[Pirate Message] Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot.', 'game');
    return true;
  }
  return false;
}

export function handleExpansionSpadeDig(world: WorldHost, player: ServerPlayer): boolean {
  // 1. Pirate's Treasure — Falador Park Dig!
  if (getStage(player, 'pirates_treasure') === 3 && player.plane === 0) {
    const nearFaladorPark =
      Math.abs(player.x - FALADOR_ANCHORS.pirateTreasureDig.x) <= 22 &&
      Math.abs(player.z - FALADOR_ANCHORS.pirateTreasureDig.z) <= 22;
    if (nearFaladorPark) {
      if (!player.tutorialFlags.pt_gardener_slain) {
        const g = world.spawnNpc('gardener', 0, player.x + 1, player.z, {
          temporary: true,
          ownerPlayerId: player.id,
          despawnTicks: 180,
        });
        if (g) g.combatTargetPlayerId = player.id;
        world.addChat(player, 'Gardener shouts: "Oi! Keep off the flowers!" Defeat the Gardener and dig again!', 'alert');
        return true;
      }
      world.removeItem(player, 'pirate_message', 1);
      completeQuest(world, player, 'pirates_treasure');
      return true;
    }
  }

  // 2. X Marks the Spot — 4 Sequential Digs across Lumbridge & Draynor!
  if (getStage(player, 'x_marks_the_spot') === 1 && player.plane === 0) {
    const step = getBitCounter(player, 'xmts_dig', 3);
    // Synced to 1:1.02 hand-authored Lumbridge & Draynor region bounds!
    const inLumbridge = player.x >= 385 && player.x <= 495 && player.z >= 760 && player.z <= 875;
    const inDraynor = player.x >= 285 && player.x <= 375 && player.z >= 740 && player.z <= 850;

    if (step === 0 && inLumbridge) {
      setBitCounter(player, 'xmts_dig', 1, 3);
      world.addChat(player, 'X Marks the Spot (1/4): Found Clue 2! Dig near Lumbridge Castle Kitchen!', 'milestone');
      return true;
    }
    if (step === 1 && inLumbridge) {
      setBitCounter(player, 'xmts_dig', 2, 3);
      world.addChat(player, 'X Marks the Spot (2/4): Found Clue 3! Head west to Draynor Village Jail and dig!', 'milestone');
      return true;
    }
    if (step === 2 && inDraynor) {
      setBitCounter(player, 'xmts_dig', 3, 3);
      giveItemSafe(world, player, 'mysterious_orb', 1);
      world.addChat(player, 'X Marks the Spot (3/4): Found a Mysterious orb! Dig inside the Draynor Pig Pen!', 'milestone');
      return true;
    }
    if (step === 3 && inDraynor) {
      giveItemSafe(world, player, 'ancient_casket', 1);
      setStage(world, player, 'x_marks_the_spot', 2);
      world.addChat(player, 'You unearth the Ancient casket! Deliver it to Veos at Port Sarim Docks (or The Sheared Ram)!', 'milestone');
      return true;
    }
  }

  return false;
}

export function onExpansionNpcKilled(
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
): void {
  const typeId = npc.archetype.typeId;

  // Witch's Potion — Any Rat drops Rat's Tail while on Stage 1!
  if (
    getStage(killer, 'witchs_potion') === 1 &&
    (typeId === 'giant_rat' || typeId === 'rat') &&
    !ownsAnywhere(world, killer, 'rats_tail')
  ) {
    world.addGroundItem('rats_tail', 1, npc.plane, npc.x, npc.z, {
      ownerPlayerId: killer.id,
      publicTicks: 100,
      despawnTicks: 200,
    });
    world.addChat(killer, "The rat drops a Rat's tail for Hetty's potion!");
  }

  // Shield of Arrav — Jonny the Beard drops Intel Report!
  if (typeId === 'jonny_the_beard' && getStage(killer, 'shield_of_arrav') === 1) {
    world.addGroundItem('intel_report', 1, npc.plane, npc.x, npc.z, {
      ownerPlayerId: killer.id,
      publicTicks: 100,
      despawnTicks: 200,
    });
    world.addChat(killer, 'Jonny the Beard drops the Intel report! Return to Straven!');
  }

  // Pirate's Treasure — Falador Park Gardener slain!
  if (typeId === 'gardener' && getStage(killer, 'pirates_treasure') === 3) {
    killer.tutorialFlags.pt_gardener_slain = true;
    killer.dirty = true;
    world.addChat(killer, 'You defeated the Gardener! Dig with your Spade again to claim Hector\'s Treasure!', 'milestone');
  }

  // The Corsair Curse — Ithoi the Navigator defeated (`ithoi_the_navigator` OR map-spawned `ithoi`)!
  if ((typeId === 'ithoi_the_navigator' || typeId === 'ithoi') && getStage(killer, 'the_corsair_curse') === 2) {
    setStage(world, killer, 'the_corsair_curse', 3);
    world.addChat(killer, 'You defeated Ithoi the Navigator! Report back to Captain Tock to lift the Corsair Curse!', 'milestone');
  }

  // Below Ice Mountain — Ancient Guardian defeated!
  if (typeId === 'ancient_guardian' && getStage(killer, 'below_ice_mountain') === 2) {
    setStage(world, killer, 'below_ice_mountain', 3);
    world.addChat(killer, 'You vanquished the Ancient Guardian! Speak with Willow to finish Below Ice Mountain!', 'milestone');
  }

  // Stronghold of Security — 4-Piece Skull Sceptre Drops (1/33 each!)
  const SCEPTRE_DROPS: Record<string, string> = {
    minotaur: 'right_skull_half',
    flesh_crawler: 'bottom_of_sceptre',
    catablepon: 'top_of_sceptre',
    ankou: 'left_skull_half',
  };
  const sceptrePiece = SCEPTRE_DROPS[typeId];
  if (sceptrePiece && Math.random() < 1 / 33) {
    world.addGroundItem(sceptrePiece, 1, npc.plane, npc.x, npc.z, {
      ownerPlayerId: killer.id,
      publicTicks: 100,
      despawnTicks: 200,
    });
    world.addChat(killer, `A rare ${sceptrePiece.replace(/_/g, ' ')} drops to the floor!`, 'milestone');
  }

  // Obor Giant Key (1/128 Hill Giants) & Bryophyta Mossy Key (1/150 Moss Giants)!
  if (typeId === 'hill_giant' && Math.random() < 1 / 128) {
    world.addGroundItem('giant_key', 1, npc.plane, npc.x, npc.z, {
      ownerPlayerId: killer.id,
      publicTicks: 100,
      despawnTicks: 200,
    });
    world.addChat(killer, 'A Giant key drops from the Hill Giant! (Unlocks Obor in Edgeville Dungeon!)', 'milestone');
  }
  if (typeId === 'moss_giant' && Math.random() < 1 / 150) {
    world.addGroundItem('mossy_key', 1, npc.plane, npc.x, npc.z, {
      ownerPlayerId: killer.id,
      publicTicks: 100,
      despawnTicks: 200,
    });
    world.addChat(killer, 'A Mossy key drops from the Moss Giant! (Unlocks Bryophyta in Varrock Sewers!)', 'milestone');
  }
}

/**
 * Unified C2S message router for the F2P expansion opcodes (`canoe_travel`,
 * `stronghold_answer`, `makeover_salon`). Wire in 1 line inside `server/systems/index.ts`.
 */
export function handleExpansionMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'canoe_travel') {
    return handleCanoeTravel(world, player, msg.stationId, msg.tier, msg.destId);
  }
  if (msg.t === 'stronghold_answer') {
    return handleStrongholdAnswer(world, player, msg.doorId, msg.optionIndex);
  }
  if (msg.t === 'makeover_salon') {
    return handleMakeoverSalonMessage(world, player, msg.mode, msg.appearance);
  }
  return false;
}

// Re-export completeQuest helper & QUESTS_BY_ID sanity check
export const EXPANSION_QUEST_IDS: readonly QuestId[] = [
  'shield_of_arrav',
  'prince_ali_rescue',
  'black_knights_fortress',
  'the_knights_sword',
  'pirates_treasure',
  'witchs_potion',
  'misthalin_mystery',
  'the_corsair_curse',
  'x_marks_the_spot',
  'below_ice_mountain',
] as const;

export const EXPANSION_QUEST_POINTS = EXPANSION_QUEST_IDS.reduce(
  (sum, qid) => sum + (QUESTS_BY_ID[qid]?.rewards.questPoints ?? 0),
  0
); // Exact: 1 + 3 + 3 + 1 + 2 + 1 + 1 + 2 + 1 + 1 = 16 QP (+ 28 existing = 44 QP!)
