// Authentic 12 Classic F2P Quests (28 Quest Points Total)
// 1. Cook's Assistant   2. Sheep Shearer   3. Goblin Diplomacy   4. The Restless Ghost
// 5. Rune Mysteries     6. Vampyre Slayer  7. Romeo & Juliet     8. Demon Slayer
// 9. Dragon Slayer     10. Imp Catcher    11. Doric's Quest     12. Ernest the Chicken

import { getItem } from '../../shared/items.js';
import {
  MAX_QUEST_POINTS,
  QUESTS_BY_ID,
  getTotalQuestPoints,
  type QuestId,
} from '../../shared/quests.js';
import { SKILL_META, type SkillId } from '../../shared/skills.js';
import { CRANDOR_DOCK, INVENTORY_SIZE, type WorldObjectDef } from '../../shared/types.js';
import { VARROCK_ANCHORS } from '../../shared/regions/varrock.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { openShop } from './shops.js';
import { isValidSlot } from './security.js';
import {
  buildExpansionQuestNpcDialogue,
  handleExpansionItemOnItem,
  handleExpansionItemOnObject,
  handleExpansionObjectInteract,
  onExpansionNpcKilled,
} from './quests_f2p_expansion.js';
import {
  buildBonusQuestNpcDialogue,
  handleBonusItemOnItem,
  handleBonusItemOnObject,
  handleBonusObjectInteract,
  onBonusNpcKilled,
} from './bonus_expansion.js';
import {
  buildWave6NpcDialogue,
  handleWave6ItemOnItem,
  handleWave6ObjectInteract,
  onWave6NpcKilled,
} from './wave6_endgame.js';

function chainDialogueSteps(
  world: WorldHost,
  player: ServerPlayer,
  steps: ActiveDialogueStep[]
): ActiveDialogueStep | null {
  if (steps.length === 0) return null;
  if (steps.length === 1) return steps[0];
  const buildAt = (idx: number): ActiveDialogueStep => {
    const cur = steps[idx];
    if (idx >= steps.length - 1 || cur.options?.length) return cur;
    const origContinue = cur.onContinue;
    return {
      ...cur,
      onContinue: () => {
        if (origContinue) origContinue();
        world.sendDialogue(player, buildAt(idx + 1));
      },
    };
  };
  return buildAt(0);
}

// ============================================================================
// HELPERS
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

function ownsItemAnywhere(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string
): boolean {
  if (world.countItem(player, itemId, { includeNoted: false }) > 0) return true;
  for (const eq of Object.values(player.equipment)) {
    if (eq && eq.itemId === itemId) return true;
  }
  for (const bankItem of player.bank.items) {
    if (bankItem.itemId === itemId && bankItem.qty > 0) return true;
  }
  return false;
}

function giveQuestItem(
  world: WorldHost,
  player: ServerPlayer,
  itemId: string,
  qty = 1
): void {
  world.giveItem(player, itemId, qty, { dropIfFull: true });
  world.recalcWeight(player);
  world.sendInventory(player);
}

function getFlagBitCounter(player: ServerPlayer, prefix: string): number {
  let val = 0;
  for (let b = 0; b < 5; b++) {
    if (player.tutorialFlags[`${prefix}_b${b}`]) val |= 1 << b;
  }
  return val;
}

function setFlagBitCounter(
  player: ServerPlayer,
  prefix: string,
  value: number
): void {
  const clamped = Math.max(0, Math.min(31, Math.floor(value)));
  for (let b = 0; b < 5; b++) {
    const key = `${prefix}_b${b}`;
    if ((clamped & (1 << b)) !== 0) {
      player.tutorialFlags[key] = true;
    } else {
      delete player.tutorialFlags[key];
    }
  }
  player.dirty = true;
}

function summonDelrithForPlayer(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const stoneX = VARROCK_ANCHORS.darkWizardsCircle.x;
  const stoneZ = VARROCK_ANCHORS.darkWizardsCircle.z;
  const nearby = world.getNearbyNpcs(0, stoneX, stoneZ, 18);
  const existing = nearby.find(
    (n) => !n.dead && n.typeId === 'delrith' && n.ownerPlayerId === player.id
  );
  if (existing) {
    existing.combatTargetPlayerId = player.id;
    return false;
  }
  const boss = world.spawnNpc('delrith', 0, stoneX, stoneZ + 2, {
    temporary: true,
    ownerPlayerId: player.id,
    despawnTicks: 240,
    facing: 0,
  });
  if (!boss) return false;
  boss.combatTargetPlayerId = player.id;
  world.sendSfx(player, 'boss_spawn', boss.x, boss.z);
  world.queueOverhead(
    {
      entityKind: 1,
      entityId: boss.id,
      color: 1,
      effect: 0,
      text: 'I AM DELRITH! VARROCK SHALL BURN!',
    },
    boss.plane,
    boss.x,
    boss.z
  );
  world.addChat(
    player,
    'The ancient demon Delrith bursts forth from the Dark Wizards\' Stone Circle! Wield Silverlight to banish him!',
    'alert'
  );
  return true;
}

export function tickQuestProximityTriggers(
  world: WorldHost,
  player: ServerPlayer
): void {
  if (player.dead || player.plane !== 0 || world.tick % 2 !== 0) return;

  // Demon Slayer Stage 2/3: stepping into the Dark Wizards' Stone Circle summons Delrith!
  const dsStage = getStage(player, 'demon_slayer');
  if (
    (dsStage === 2 || dsStage === 3) &&
    Math.abs(player.x - VARROCK_ANCHORS.darkWizardsCircle.x) <= 10 &&
    Math.abs(player.z - VARROCK_ANCHORS.darkWizardsCircle.z) <= 10
  ) {
    if (dsStage === 2) {
      setStage(world, player, 'demon_slayer', 3);
    }
    world.playPlayerAnim(player, 'attack_magic', 2);
    summonDelrithForPlayer(world, player);
  }
}

// ============================================================================
// QUEST COMPLETION & REWARD DISPATCH
// ============================================================================

export function completeQuest(
  world: WorldHost,
  player: ServerPlayer,
  questId: QuestId
): void {
  const def = QUESTS_BY_ID[questId];
  if (!def) return;
  if (getStage(player, questId) >= def.completeStage) return;

  player.quests[questId] = def.completeStage;
  player.questPoints = getTotalQuestPoints(player.quests);
  player.dirty = true;

  const rewardLines: string[] = [
    `${def.rewards.questPoints} Quest Point${def.rewards.questPoints === 1 ? '' : 's'}`,
  ];

  if (def.rewards.xp) {
    for (const [skillKey, amount] of Object.entries(def.rewards.xp)) {
      if (!amount || amount <= 0) continue;
      const skill = skillKey as SkillId;
      world.grantXp(player, skill, amount);
      rewardLines.push(`${amount.toLocaleString()} ${SKILL_META[skill].name} XP`);
    }
  }

  if (def.rewards.items) {
    for (const item of def.rewards.items) {
      const itemDef = getItem(item.itemId);
      const alreadyOwnsUnique =
        itemDef && !itemDef.stackable && ownsItemAnywhere(world, player, item.itemId);
      if (!alreadyOwnsUnique) {
        world.giveItem(player, item.itemId, item.qty, { dropIfFull: true });
      }
      const itemName = itemDef?.name ?? item.itemId;
      rewardLines.push(item.qty > 1 ? `${item.qty.toLocaleString()} x ${itemName}` : itemName);
    }
  }

  if (def.rewards.unlockText) {
    rewardLines.push(def.rewards.unlockText);
  }

  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSkills(player);
  world.sendQuests(player);
  world.sendJson(player, {
    t: 'quest_complete',
    questId,
    title: def.name,
    questPointsAwarded: def.rewards.questPoints,
    rewardLines,
  });
  world.sendSfx(player, 'quest_complete', player.x, player.z);
  world.addChat(
    player,
    `Congratulations! You have completed ${def.name}! (+${def.rewards.questPoints} QP, total ${player.questPoints} QP)`,
    'milestone'
  );
  world.savePlayerDirty(player, true);
}

// ============================================================================
// QUEST NPC DIALOGUES
// ============================================================================

export function buildQuestNpcDialogue(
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
    // ------------------------------------------------------------------------
    // 1. COOK'S ASSISTANT — Lumbridge Cook (110, 164, 0)
    // ------------------------------------------------------------------------
    case 'lumbridge_cook': {
      const stage = getStage(player, 'cooks_assistant');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            "What am I to do?! I'm in terrible trouble!",
            "It's Duke Horacio's birthday today and I completely forgot to buy the ingredients for his cake!",
          ],
          options: [
            { id: 'accept', label: "I'm always happy to help a cook in distress." },
            { id: 'decline', label: "I'm busy right now, sorry." },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'cooks_assistant', 1);
              world.addChat(player, "You have started the quest: Cook's Assistant!", 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Oh thank you, thank you! I need three fresh ingredients:',
                  '1 Egg (from the Chicken Coop east across River Lum), 1 Bucket of Milk (from the Dairy Cow east of Lumbridge), and 1 Pot of Flour (pick Wheat north-west and mill it at Mill Lane Mill)!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Oh dear, oh dear... I suppose the Duke will have my head!'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        const doneEgg = Boolean(player.tutorialFlags.ca_egg);
        const doneMilk = Boolean(player.tutorialFlags.ca_milk);
        const doneFlour = Boolean(player.tutorialFlags.ca_flour);
        const invEgg = world.countItem(player, 'egg', { includeNoted: false }) >= 1;
        const invMilk = world.countItem(player, 'bucket_of_milk', { includeNoted: false }) >= 1;
        const invFlour = world.countItem(player, 'pot_of_flour', { includeNoted: false }) >= 1;

        const canEgg = !doneEgg && invEgg;
        const canMilk = !doneMilk && invMilk;
        const canFlour = !doneFlour && invFlour;

        const willComplete =
          (doneEgg || canEgg) && (doneMilk || canMilk) && (doneFlour || canFlour);

        if (willComplete) {
          return {
            ...base,
            lines: [
              'You brought everything! A fresh Egg, a Bucket of Milk, and a Pot of Flour!',
              'You have saved my job! Please accept my eternal gratitude — and feel free to use my Cook-o-matic 100 range anytime!',
            ],
            onContinue: () => {
              if (getStage(player, 'cooks_assistant') !== 1) return;
              const needEgg = !player.tutorialFlags.ca_egg;
              const needMilk = !player.tutorialFlags.ca_milk;
              const needFlour = !player.tutorialFlags.ca_flour;
              if (
                (needEgg && world.countItem(player, 'egg', { includeNoted: false }) < 1) ||
                (needMilk && world.countItem(player, 'bucket_of_milk', { includeNoted: false }) < 1) ||
                (needFlour && world.countItem(player, 'pot_of_flour', { includeNoted: false }) < 1)
              ) {
                world.addChat(player, 'You no longer have all the remaining ingredients!', 'game');
                return;
              }
              if (needEgg) world.removeItem(player, 'egg', 1, { noted: false });
              if (needMilk) world.removeItem(player, 'bucket_of_milk', 1, { noted: false });
              if (needFlour) world.removeItem(player, 'pot_of_flour', 1, { noted: false });
              delete player.tutorialFlags.ca_egg;
              delete player.tutorialFlags.ca_milk;
              delete player.tutorialFlags.ca_flour;
              completeQuest(world, player, 'cooks_assistant');
            },
          };
        }

        if (canEgg || canMilk || canFlour) {
          const brought: string[] = [];
          if (canEgg) brought.push('Egg');
          if (canMilk) brought.push('Bucket of Milk');
          if (canFlour) brought.push('Pot of Flour');
          return {
            ...base,
            lines: [
              `Splendid! I can take your ${brought.join(' and ')} right now and keep them fresh while you fetch the rest!`,
            ],
            onContinue: () => {
              if (getStage(player, 'cooks_assistant') !== 1) return;
              const taken: string[] = [];
              if (!player.tutorialFlags.ca_egg && world.countItem(player, 'egg', { includeNoted: false }) >= 1) {
                world.removeItem(player, 'egg', 1, { noted: false });
                player.tutorialFlags.ca_egg = true;
                taken.push('Egg');
              }
              if (!player.tutorialFlags.ca_milk && world.countItem(player, 'bucket_of_milk', { includeNoted: false }) >= 1) {
                world.removeItem(player, 'bucket_of_milk', 1, { noted: false });
                player.tutorialFlags.ca_milk = true;
                taken.push('Bucket of Milk');
              }
              if (!player.tutorialFlags.ca_flour && world.countItem(player, 'pot_of_flour', { includeNoted: false }) >= 1) {
                world.removeItem(player, 'pot_of_flour', 1, { noted: false });
                player.tutorialFlags.ca_flour = true;
                taken.push('Pot of Flour');
              }
              if (taken.length > 0) {
                world.recalcWeight(player);
                world.sendInventory(player);
                world.addChat(player, `You hand the Cook: ${taken.join(', ')}.`, 'game');
                world.savePlayerDirty(player, false);
              }
            },
          };
        }

        const missing: string[] = [];
        if (!doneEgg) missing.push('1 Egg (Chicken Coop east of River Lum)');
        if (!doneMilk) missing.push('1 Bucket of Milk (milk the Dairy Cow east of Lumbridge)');
        if (!doneFlour) missing.push('1 Pot of Flour (pick Wheat & grind at Mill Lane Mill)');
        return {
          ...base,
          lines: [
            'How are you getting on with the birthday cake ingredients?',
            `I still need: ${missing.join('; ')}.`,
          ],
        };
      }

      return {
        ...base,
        lines: [
          'The Duke loved his birthday cake! You are welcome to use my Cook-o-matic range whenever you like — it burns far less food.',
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 2. SHEEP SHEARER — Fred the Farmer (102, 133, 0)
    // ------------------------------------------------------------------------
    case 'fred_the_farmer': {
      const stage = getStage(player, 'sheep_shearer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            "What are you doing on my land? You're not the one who keeps leaving my gates open, are you?",
            "Actually, if you're looking for work, I'm short on time and need 20 Balls of Wool!",
          ],
          options: [
            { id: 'accept', label: "I'm looking for a quest — I'll get your wool!" },
            { id: 'decline', label: 'No thanks, I have other errands.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'sheep_shearer', 1);
              world.addChat(player, 'You have started the quest: Sheep Shearer!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Grand! Bring me 20 Balls of Wool and I will pay you 60 coins.',
                  'There is a spare pair of Shears right here in my house. Shear the sheep in the pen and spin the wool on the 1st floor of Lumbridge Castle!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Suit yourself, city folk!'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        const delivered = getFlagBitCounter(player, 'sheep_wool');
        const remaining = Math.max(0, 20 - delivered);
        const balls = world.countItem(player, 'ball_of_wool', { includeNoted: false });
        if (balls >= remaining) {
          return {
            ...base,
            lines: [
              'Well I never — all 20 Balls of Wool, spun nice and neat!',
              'Here are your 60 coins, friend. Pleasure doing business with you!',
            ],
            onContinue: () => {
              if (getStage(player, 'sheep_shearer') !== 1) return;
              const liveNeed = Math.max(0, 20 - getFlagBitCounter(player, 'sheep_wool'));
              if (world.countItem(player, 'ball_of_wool', { includeNoted: false }) < liveNeed) {
                world.addChat(player, `You need ${liveNeed} more Balls of Wool in your inventory!`, 'game');
                return;
              }
              if (liveNeed > 0) {
                world.removeItem(player, 'ball_of_wool', liveNeed, { noted: false });
              }
              setFlagBitCounter(player, 'sheep_wool', 0);
              completeQuest(world, player, 'sheep_shearer');
            },
          };
        }
        if (balls > 0) {
          return {
            ...base,
            lines: [
              `I can take those ${balls} Ball${balls === 1 ? '' : 's'} of Wool now! That will bring you to ${delivered + balls}/20.`,
            ],
            onContinue: () => {
              if (getStage(player, 'sheep_shearer') !== 1) return;
              const curDel = getFlagBitCounter(player, 'sheep_wool');
              const curNeed = Math.max(0, 20 - curDel);
              const curInv = world.countItem(player, 'ball_of_wool', { includeNoted: false });
              const take = Math.min(curNeed, curInv);
              if (take <= 0) return;
              world.removeItem(player, 'ball_of_wool', take, { noted: false });
              const nextDel = curDel + take;
              setFlagBitCounter(player, 'sheep_wool', nextDel);
              world.recalcWeight(player);
              world.sendInventory(player);
              world.addChat(
                player,
                `You hand Fred ${take} Balls of Wool (${nextDel}/20 delivered).`,
                'game'
              );
              world.savePlayerDirty(player, false);
            },
          };
        }
        return {
          ...base,
          lines: [
            `How are those 20 Balls of Wool coming along? You have delivered ${delivered}/20 so far.`,
            'Shear the sheep outside with Shears and spin the wool at Lumbridge Castle (1st floor).',
          ],
        };
      }

      return {
        ...base,
        lines: ['Thanks again for shearing my flock! Feel free to shear them whenever you need wool.'],
      };
    }

    // ------------------------------------------------------------------------
    // 3. GOBLIN DIPLOMACY — General Wartface & General Bentnoze (24..26, 24, 0)
    // ------------------------------------------------------------------------
    case 'general_wartface':
    case 'general_bentnoze': {
      const stage = getStage(player, 'goblin_diplomacy');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'General Wartface: "Green armour best! Much more gobliny!"',
            'General Bentnoze: "No! Red armour best! Scares humans more!"',
            'Both generals glare at you. "Hey human! Settle this argument!"',
          ],
          options: [
            { id: 'accept', label: 'Do you want me to pick an armour colour for you?' },
            { id: 'decline', label: "I'll leave you two to argue." },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'goblin_diplomacy', 1);
              world.addChat(player, 'You have started the quest: Goblin Diplomacy!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Hmm... maybe try something totally new! Bring us ORANGE goblin armour first!',
                  '(Tip: Find 3 Goblin Mails around camp or from Goblins, and buy Orange & Blue dyes from Aggie in Draynor Village!)',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Bah! Useless human! Green best! — No, red best!'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        if (world.countItem(player, 'orange_goblin_mail', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'Ooh, orange goblin mail! Let us try it on...',
              'Blegh! No, I look like a giant pumpkin! Bring us BLUE goblin armour next!',
            ],
            onContinue: () => {
              if (getStage(player, 'goblin_diplomacy') !== 1) return;
              if (world.countItem(player, 'orange_goblin_mail', { includeNoted: false }) < 1) {
                return;
              }
              world.removeItem(player, 'orange_goblin_mail', 1, { noted: false });
              world.recalcWeight(player);
              world.sendInventory(player);
              setStage(world, player, 'goblin_diplomacy', 2);
              world.addChat(
                player,
                'The generals disliked orange armour. Bring them Blue Goblin Mail next.',
                'game'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'Where is our ORANGE goblin mail?!',
            'Use Orange Dye (or mix Red + Yellow Dye from Aggie in Draynor) on a piece of Goblin Mail!',
          ],
        };
      }

      if (stage === 2) {
        if (world.countItem(player, 'blue_goblin_mail', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'Let us see how blue goblin mail looks...',
              'Ugh! Blue looks awful! Wait... what about plain old BROWN goblin armour?',
              'Bring us plain brown Goblin Mail!',
            ],
            onContinue: () => {
              if (getStage(player, 'goblin_diplomacy') !== 2) return;
              if (world.countItem(player, 'blue_goblin_mail', { includeNoted: false }) < 1) {
                return;
              }
              world.removeItem(player, 'blue_goblin_mail', 1, { noted: false });
              world.recalcWeight(player);
              world.sendInventory(player);
              setStage(world, player, 'goblin_diplomacy', 3);
              world.addChat(
                player,
                'The generals disliked blue armour too! Bring them plain Brown Goblin Mail.',
                'game'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'We want to try BLUE goblin mail next! Use Blue Dye from Aggie in Draynor on Goblin Mail.',
          ],
        };
      }

      if (stage === 3) {
        if (world.countItem(player, 'goblin_mail', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'YES! Plain brown goblin armour is magnificent! We both agree!',
              'You very smart human! Take this shiny Gold Bar as a reward!',
            ],
            onContinue: () => {
              if (getStage(player, 'goblin_diplomacy') !== 3) return;
              if (world.countItem(player, 'goblin_mail', { includeNoted: false }) < 1) {
                return;
              }
              world.removeItem(player, 'goblin_mail', 1, { noted: false });
              completeQuest(world, player, 'goblin_diplomacy');
            },
          };
        }
        return {
          ...base,
          lines: ['Bring us plain brown Goblin Mail so we can see how it looks!'],
        };
      }

      return {
        ...base,
        lines: ['Brown armour best! Both generals happy now!'],
      };
    }

    // ------------------------------------------------------------------------
    // 4. THE RESTLESS GHOST — Father Aereck, Father Urhney, Restless Ghost
    // ------------------------------------------------------------------------
    case 'father_aereck': {
      const stage = getStage(player, 'restless_ghost');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Welcome to the church of holy Saradomin, young adventurer.',
            'Alas, I am deeply troubled — a restless ghost has been haunting our graveyard to the south!',
          ],
          options: [
            { id: 'accept', label: "I'm looking for a quest — I'll help put the ghost to rest!" },
            { id: 'decline', label: 'Sounds spooky, I should go.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'restless_ghost', 1);
              world.addChat(player, 'You have started the quest: The Restless Ghost!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Bless you! Go south-west into Lumbridge Swamp and find my old mentor, Father Urhney, in his shed.',
                  'He knows how mortals can speak with the spirits of the dead!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['May Saradomin guide your footsteps nonetheless.'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Please seek out Father Urhney in his shed in Lumbridge Swamp to the south-west.',
          ],
        };
      }
      if (stage === 2) {
        return {
          ...base,
          lines: [
            'Equip the Amulet of Ghostspeak from Father Urhney and open the coffin in our graveyard just south of the church.',
          ],
        };
      }
      if (stage === 3) {
        return {
          ...base,
          lines: [
            "The ghost's skull was hidden in the Wizards' Tower Basement! Travel south of Draynor, climb down the ladder, and search the altar.",
          ],
        };
      }
      if (stage === 4) {
        return {
          ...base,
          lines: [
            'You recovered the Muddy Skull! Use it on the coffin in the graveyard south of here to give the spirit peace.',
          ],
        };
      }
      return {
        ...base,
        lines: [
          'Thank you again for laying the poor soul in our graveyard to rest. May Saradomin bless you!',
        ],
      };
    }

    case 'father_urhney': {
      const stage = getStage(player, 'restless_ghost');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Go away! I am meditating!',
            'Unless Father Aereck sent you on urgent church business, leave a hermit in peace!',
          ],
        };
      }
      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Father Aereck sent you about a ghost in Lumbridge Graveyard? Honestly, that man cannot handle a single spirit on his own!',
            'Here — take this Amulet of Ghostspeak. Wear it around your neck, open the coffin in the graveyard, and ask the ghost what it wants.',
          ],
          onContinue: () => {
            if (getStage(player, 'restless_ghost') !== 1) return;
            if (!ownsItemAnywhere(world, player, 'amulet_of_ghostspeak')) {
              giveQuestItem(world, player, 'amulet_of_ghostspeak', 1);
            }
            setStage(world, player, 'restless_ghost', 2);
            world.addChat(
              player,
              'Father Urhney hands you an Amulet of Ghostspeak. Equip it and open the Lumbridge Graveyard coffin!',
              'game'
            );
          },
        };
      }
      if (!ownsItemAnywhere(world, player, 'amulet_of_ghostspeak')) {
        return {
          ...base,
          lines: [
            'Lost your Amulet of Ghostspeak already?! *Sigh* Take this spare one and try not to drop it in the swamp.',
          ],
          onContinue: () => {
            if (!ownsItemAnywhere(world, player, 'amulet_of_ghostspeak')) {
              giveQuestItem(world, player, 'amulet_of_ghostspeak', 1);
            }
          },
        };
      }
      return {
        ...base,
        lines: ['You already have the Amulet of Ghostspeak. Now let me meditate in peace!'],
      };
    }

    case 'restless_ghost': {
      const stage = getStage(player, 'restless_ghost');
      const wearingAmulet = player.equipment.neck?.itemId === 'amulet_of_ghostspeak';
      if (!wearingAmulet) {
        world.addChat(
          player,
          'You cannot understand the ghost! Equip an Amulet of Ghostspeak first.',
          'game'
        );
        return {
          ...base,
          lines: ['Wooo wooo wooo! Woooo wooo!'],
        };
      }

      if (stage === 2) {
        return {
          ...base,
          lines: [
            'Oh! A mortal who can understand me!',
            "I cannot rest because a wicked warlock stole my skull and hid it upon an altar in the Wizards' Tower Basement, south of Draynor Village!",
            'Please retrieve my skull and place it back in my coffin!',
          ],
          onContinue: () => {
            setStage(world, player, 'restless_ghost', 3);
            world.addChat(
              player,
              "The Restless Ghost asked you to recover his skull from the Wizards' Tower Basement.",
              'game'
            );
          },
        };
      }
      if (stage === 3) {
        return {
          ...base,
          lines: [
            "My skull is hidden on an altar in the Wizards' Tower Basement, south of Draynor Village. Beware the warlock guarding it!",
          ],
        };
      }
      if (stage === 4) {
        return {
          ...base,
          lines: ['You found my skull! Please use the Muddy Skull on my coffin so I may finally rest!'],
        };
      }
      return {
        ...base,
        lines: ['Thank you, kind mortal. I am finally at peace.'],
      };
    }

    // ------------------------------------------------------------------------
    // 5. RUNE MYSTERIES + DRAGON SLAYER SHIELD — Duke Horacio
    // ------------------------------------------------------------------------
    case 'duke_horacio': {
      const dsStage = getStage(player, 'dragon_slayer');
      if (dsStage >= 2 && !ownsItemAnywhere(world, player, 'anti_dragon_shield')) {
        return {
          ...base,
          lines: [
            'Greetings, citizen. I am Duke Horacio of Lumbridge.',
            'How may I assist you today?',
          ],
          options: [
            {
              id: 'dragon_shield',
              label: 'I seek a shield that will protect me from dragonbreath.',
            },
            {
              id: 'other_matter',
              label: 'I wanted to ask about another matter (Rune Mysteries).',
            },
          ],
          onOption: (opt) => {
            if (opt === 'dragon_shield') {
              if (
                getStage(player, 'dragon_slayer') < 2 ||
                ownsItemAnywhere(world, player, 'anti_dragon_shield')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              giveQuestItem(world, player, 'anti_dragon_shield', 1);
              world.addChat(
                player,
                'Duke Horacio hands you an Anti-dragon shield! Equip it when fighting Elvarg or Red Dragons.',
                'game'
              );
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'A dragon on Crandor Island?! Take this Anti-dragon shield from my royal armoury at once!',
                  'Equip it in your shield slot — it absorbs the brunt of deadly dragonfire!',
                ],
              });
            } else {
              // Temporarily present standard Rune Mysteries dialogue
              const rmStage = getStage(player, 'rune_mysteries');
              if (rmStage === 0) {
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    'My servants unearthed a mysterious Air Talisman in the castle grounds. Would you deliver it to Archmage Sedridor at the Wizards\' Tower?',
                  ],
                  options: [
                    { id: 'accept_rm', label: 'Certainly, Your Grace — I will deliver the talisman!' },
                    { id: 'decline_rm', label: 'Perhaps another time, Your Grace.' },
                  ],
                  onOption: (rmOpt) => {
                    if (rmOpt === 'accept_rm') {
                      if (!ownsItemAnywhere(world, player, 'air_talisman')) {
                        giveQuestItem(world, player, 'air_talisman', 1);
                      }
                      setStage(world, player, 'rune_mysteries', 1);
                      world.addChat(player, 'You have started the quest: Rune Mysteries!', 'game');
                      world.sendDialogue(player, {
                        ...base,
                        lines: [
                          'Splendid! Take this Air Talisman to Archmage Sedridor in the basement of the Wizards\' Tower, south of Draynor Village.',
                        ],
                      });
                    } else {
                      world.sendDialogue(player, null);
                    }
                  },
                });
              } else {
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    rmStage >= 4
                      ? 'Lumbridge is proud of your runecrafting discoveries! Stay safe against that dragon.'
                      : 'Best of luck assisting Archmage Sedridor at the Wizards\' Tower!',
                  ],
                });
              }
            }
          },
        };
      }

      const stage = getStage(player, 'rune_mysteries');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Greetings, citizen. I am Duke Horacio of Lumbridge.',
            'My servants unearthed a mysterious Air Talisman in the castle grounds. Would you deliver it to Archmage Sedridor at the Wizards\' Tower?',
          ],
          options: [
            { id: 'accept', label: 'Certainly, Your Grace — I will deliver the talisman!' },
            { id: 'decline', label: 'Perhaps another time, Your Grace.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              if (!ownsItemAnywhere(world, player, 'air_talisman')) {
                giveQuestItem(world, player, 'air_talisman', 1);
              }
              setStage(world, player, 'rune_mysteries', 1);
              world.addChat(player, 'You have started the quest: Rune Mysteries!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Splendid! Take this Air Talisman to Archmage Sedridor in the basement of the Wizards\' Tower, south of Draynor Village.',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Very well. Speak to me again should you change your mind.'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        if (!ownsItemAnywhere(world, player, 'air_talisman')) {
          return {
            ...base,
            lines: [
              'Misplaced the Air Talisman? Fortunately my guards found another — take it to Archmage Sedridor in the Wizards\' Tower Basement!',
            ],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'air_talisman')) {
                giveQuestItem(world, player, 'air_talisman', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            "Please deliver the Air Talisman to Archmage Sedridor in the Wizards' Tower Basement south of Draynor.",
          ],
        };
      }

      if (stage < 4) {
        return {
          ...base,
          lines: ['Best of luck assisting Archmage Sedridor with his magical research!'],
        };
      }

      return {
        ...base,
        lines: [
          'Word reached me that you helped rediscover the ancient art of Runecrafting! Lumbridge is proud of you.',
        ],
      };
    }

    case 'archmage_sedridor': {
      const stage = getStage(player, 'rune_mysteries');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Welcome, adventurer, to the basement of the Wizards\' Tower! I am Archmage Sedridor.',
            'If you seek a scholarly task, speak with Duke Horacio upstairs in Lumbridge Castle.',
          ],
        };
      }

      if (stage === 1) {
        if (world.countItem(player, 'air_talisman', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'By Saradomin — an authentic Air Talisman! Duke Horacio did well to send this to me!',
              'Please take this sealed Research Package to my colleague Aubury at his Rune Shop in south-east Varrock.',
            ],
            onContinue: () => {
              if (getStage(player, 'rune_mysteries') !== 1) return;
              if (world.countItem(player, 'air_talisman', { includeNoted: false }) < 1) return;
              world.removeItem(player, 'air_talisman', 1, { noted: false });
              giveQuestItem(world, player, 'research_package', 1);
              setStage(world, player, 'rune_mysteries', 2);
              world.addChat(
                player,
                "Archmage Sedridor gives you a Research Package for Aubury at Varrock's Rune Shop.",
                'game'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'Duke Horacio sent you? Please bring the Air Talisman in your inventory so I can examine it!',
          ],
        };
      }

      if (stage === 2) {
        if (!ownsItemAnywhere(world, player, 'research_package')) {
          return {
            ...base,
            lines: [
              'Lost the Research Package? Here is a duplicate copy — deliver it straight to Aubury in Varrock!',
            ],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'research_package')) {
                giveQuestItem(world, player, 'research_package', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            "Please deliver my Research Package to Aubury at Varrock's Rune Shop in south-east Varrock.",
          ],
        };
      }

      if (stage === 3) {
        if (world.countItem(player, 'research_notes', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              "Aubury's Research Notes! Incredible — his calculations confirm how to enter the Runecrafting Altars!",
              'Take back this Air Talisman and use it on the Mysterious Ruins west of Varrock to craft Air Runes from Rune Essence!',
            ],
            onContinue: () => {
              if (getStage(player, 'rune_mysteries') !== 3) return;
              if (world.countItem(player, 'research_notes', { includeNoted: false }) < 1) return;
              world.removeItem(player, 'research_notes', 1, { noted: false });
              completeQuest(world, player, 'rune_mysteries');
            },
          };
        }
        return {
          ...base,
          lines: ['Did Aubury give you his Research Notes? Bring them to me in your inventory!'],
        };
      }

      if (!ownsItemAnywhere(world, player, 'air_talisman')) {
        return {
          ...base,
          lines: [
            'Need another Air Talisman for the Mysterious Ruins west of Varrock? Here you go, fellow Runecrafter!',
          ],
          onContinue: () => {
            if (!ownsItemAnywhere(world, player, 'air_talisman')) {
              giveQuestItem(world, player, 'air_talisman', 1);
            }
          },
        };
      }

      return {
        ...base,
        lines: [
          'Use your Air Talisman at the Mysterious Ruins west of Varrock to enter the Air Altar Temple and bind Rune Essence!',
        ],
      };
    }

    case 'shop_aubury': {
      const stage = getStage(player, 'rune_mysteries');
      if (stage === 2) {
        if (world.countItem(player, 'research_package', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'Ah! A sealed Research Package from Archmage Sedridor!',
              '*Aubury studies the parchment intently, scribbling frantic diagrams.*',
              'Fascinating! Hurry back to Archmage Sedridor with these Research Notes at once!',
            ],
            onContinue: () => {
              if (getStage(player, 'rune_mysteries') !== 2) return;
              if (world.countItem(player, 'research_package', { includeNoted: false }) < 1) return;
              world.removeItem(player, 'research_package', 1, { noted: false });
              giveQuestItem(world, player, 'research_notes', 1);
              setStage(world, player, 'rune_mysteries', 3);
              world.addChat(
                player,
                'Aubury gives you his Research Notes. Return them to Archmage Sedridor!',
                'game'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'Archmage Sedridor sent a package? Bring the Research Package in your inventory so I can inspect it (or right-click Trade to browse my Rune Shop).',
          ],
        };
      }

      if (stage === 3) {
        if (!ownsItemAnywhere(world, player, 'research_notes')) {
          return {
            ...base,
            lines: [
              'Misplaced my Research Notes? Luckily I kept a copy — bring them straight back to Archmage Sedridor!',
            ],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'research_notes')) {
                giveQuestItem(world, player, 'research_notes', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            "Don't delay — deliver my Research Notes back to Archmage Sedridor in the Wizards' Tower Basement!",
          ],
        };
      }

      // Stages 0, 1, 4: let default shopkeeper dialogue handle Aubury
      return null;
    }

    // ------------------------------------------------------------------------
    // 6. VAMPYRE SLAYER — Morgan (58, 161, 0) & Dr. Harlow (128, 93, 0)
    // ------------------------------------------------------------------------
    case 'morgan': {
      const stage = getStage(player, 'vampyre_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Please, adventurer, help our village! A terrifying vampyre named Count Draynor lurks in the manor crypt to the north!',
            'Will you help us slay this monster?',
          ],
          options: [
            { id: 'accept', label: "Ok, I'm up for an adventure!" },
            { id: 'decline', label: 'No thanks, vampyres are too dangerous.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'vampyre_slayer', 1);
              world.addChat(player, 'You have started the quest: Vampyre Slayer!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Thank you! Seek out my friend Dr. Harlow at the Blue Moon Inn in Varrock — he knows how to slay a vampyre.',
                  'Oh, and check the cupboard upstairs in my house for some Garlic; vampyres despise the smell!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Oh dear... whatever shall become of Draynor Village?'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Find Dr. Harlow at the Blue Moon Inn in south Varrock — and grab a clove of Garlic from the cupboard upstairs!',
          ],
        };
      }
      if (stage === 2) {
        return {
          ...base,
          lines: [
            "Take Dr. Harlow's Stake, a Hammer, and Garlic into Draynor Manor Crypt to the north and defeat Count Draynor!",
          ],
        };
      }
      return {
        ...base,
        lines: [
          'You slew Count Draynor! Draynor Village will sing songs of your bravery for generations!',
        ],
      };
    }

    case 'dr_harlow': {
      const stage = getStage(player, 'vampyre_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            '*Hic* Buy me a drink, why dontcha? Old Harlow has seen enough monsters for one lifetime.',
          ],
        };
      }

      if (stage === 1) {
        const hasBeer = world.countItem(player, 'beer', { includeNoted: false }) >= 1;
        if (hasBeer) {
          return {
            ...base,
            lines: [
              'Morgan sent you to slay Count Draynor? *Hic* Is that a fresh mug of Varrock Beer I see?',
            ],
            options: [
              { id: 'give_beer', label: 'Here, have a cold beer on me!' },
              { id: 'later', label: 'Not right now.' },
            ],
            onOption: (opt) => {
              if (opt === 'give_beer') {
                if (getStage(player, 'vampyre_slayer') !== 1) return;
                if (world.countItem(player, 'beer', { includeNoted: false }) < 1) {
                  world.addChat(player, 'You need a Beer in your inventory to give Dr. Harlow!', 'game');
                  return;
                }
                world.removeItem(player, 'beer', 1, { noted: false });
                giveQuestItem(world, player, 'stake', 1);
                setStage(world, player, 'vampyre_slayer', 2);
                world.addChat(
                  player,
                  'Dr. Harlow hands you a sharp wooden Stake! Bring a Hammer and Garlic to Draynor Manor Crypt.',
                  'game'
                );
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    '*Glug glug* Ahh, much better! Now listen closely:',
                    'Take this wooden Stake AND bring a Hammer in your pack to deliver the final blow to Count Draynor in Draynor Manor Crypt!',
                    "Carry Garlic from Morgan's upstairs cupboard too — it weakens the beast considerably!",
                  ],
                });
              } else {
                world.sendDialogue(player, {
                  ...base,
                  lines: ['Come back when you feel generous, friend... *Hic*'],
                });
              }
            },
          };
        }

        return {
          ...base,
          lines: [
            'Morgan sent you about Count Draynor? *Hic* Buy me a Beer first and I will tell you everything!',
            '(The Bartender right here at the Blue Moon Inn sells Beer for 2 coins.)',
          ],
        };
      }

      if (stage === 2) {
        if (!ownsItemAnywhere(world, player, 'stake')) {
          return {
            ...base,
            lines: [
              'Lost your Stake? Good thing I whittle spares — here you go! Remember to carry a Hammer too!',
            ],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'stake')) {
                giveQuestItem(world, player, 'stake', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            'Carry your Stake, a Hammer, and Garlic down the stairs inside Draynor Manor and open Count Draynor\'s coffin!',
          ],
        };
      }

      return {
        ...base,
        lines: ["Cheers to Gielinor's newest Vampyre Slayer! *Hic*"],
      };
    }

    // ------------------------------------------------------------------------
    // 7. ROMEO & JULIET — Romeo, Juliet, Father Lawrence, Apothecary (5 QP)
    // ------------------------------------------------------------------------
    case 'romeo': {
      const stage = getStage(player, 'romeo_and_juliet');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Oh, woe is me! Romeo, Romeo, why must my heart ache so?!',
            'Kind traveller, have you seen my beloved Juliet? Her father forbids us from meeting!',
          ],
          options: [
            { id: 'accept', label: 'Yes, I can deliver a message to Juliet for you!' },
            { id: 'decline', label: 'Sorry Romeo, I have my own problems.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'romeo_and_juliet', 1);
              world.addChat(player, 'You have started the quest: Romeo & Juliet!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Oh joyous day! Please find Juliet upstairs in the house west of Varrock Square (above the Blue Moon Inn) and tell her I love her!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Alas! A cruel world indeed...'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Please find Juliet upstairs west of Varrock Square and tell her Romeo waits by the fountain!',
          ],
        };
      }

      if (stage === 2) {
        if (world.countItem(player, 'juliets_message', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'A letter from my sweet Juliet! *Romeo reads it tearfully.*',
              'She says we should consult Father Lawrence at Varrock Church to the north-east! Please hurry to Father Lawrence!',
            ],
            onContinue: () => {
              if (getStage(player, 'romeo_and_juliet') !== 2) return;
              if (world.countItem(player, 'juliets_message', { includeNoted: false }) < 1) return;
              world.removeItem(player, 'juliets_message', 1, { noted: false });
              player.tutorialFlags.rj_romeo_read = true;
              world.recalcWeight(player);
              world.sendInventory(player);
              world.addChat(
                player,
                'Romeo read Juliet\'s message. Speak to Father Lawrence at Varrock Church!',
                'game'
              );
            },
          };
        }
        return {
          ...base,
          lines: [
            'Please hurry to Father Lawrence at Varrock Church north-east of the square to see how Juliet and I can be together!',
          ],
        };
      }

      if (stage === 3) {
        if (player.tutorialFlags.rj_juliet_potion) {
          return {
            ...base,
            lines: [
              'What?! Juliet drank a sleeping potion and fell into a deep trance?!',
              'Wait... she is only sleeping, you say? Ah! Well then, I suppose I had better go find her cousin Phillipa instead — what a relief! Thank you for all your help, friend!',
            ],
            onContinue: () => {
              if (getStage(player, 'romeo_and_juliet') !== 3) return;
              completeQuest(world, player, 'romeo_and_juliet');
            },
          };
        }
        return {
          ...base,
          lines: [
            'Did Father Lawrence devise a plan? Bring the Cadava Potion from the Varrock Apothecary to Juliet upstairs, then hurry back to tell me!',
          ],
        };
      }

      return {
        ...base,
        lines: ['Ah, what a whirlwind romance that was! Thanks again for your help, friend.'],
      };
    }

    case 'juliet': {
      const stage = getStage(player, 'romeo_and_juliet');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Oh Romeo, Romeo... if only someone in Varrock Square would send word from my true love.',
          ],
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Romeo sent you?! Oh, thank Saradomin!',
            'Please take this sealed Message back to Romeo in Varrock Square — and ask Father Lawrence at Varrock Church to help us!',
          ],
          onContinue: () => {
            if (!ownsItemAnywhere(world, player, 'juliets_message')) {
              giveQuestItem(world, player, 'juliets_message', 1);
            }
            setStage(world, player, 'romeo_and_juliet', 2);
            world.addChat(
              player,
              'Juliet hands you a Message for Romeo. Deliver it to Romeo or consult Father Lawrence at Varrock Church!',
              'game'
            );
          },
        };
      }

      if (stage === 2) {
        if (!player.tutorialFlags.rj_romeo_read && !ownsItemAnywhere(world, player, 'juliets_message')) {
          return {
            ...base,
            lines: ['Lost my letter? Here is another copy — please take it to Romeo!'],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'juliets_message')) {
                giveQuestItem(world, player, 'juliets_message', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            'Please speak to Romeo in Varrock Square and Father Lawrence at Varrock Church!',
          ],
        };
      }

      if (stage === 3) {
        if (player.tutorialFlags.rj_juliet_potion) {
          return {
            ...base,
            lines: [
              '*Juliet rests peacefully under the Cadava sleeping draught...* Hurry back and tell Romeo in Varrock Square!',
            ],
          };
        }
        if (world.countItem(player, 'cadava_potion', { includeNoted: false }) >= 1) {
          return {
            ...base,
            lines: [
              'You brought the Cadava Potion from the Apothecary! *Juliet takes a sip and smiles drowsily.*',
              'Quickly — run back to Romeo in Varrock Square and tell him the plan worked!',
            ],
            onContinue: () => {
              if (getStage(player, 'romeo_and_juliet') !== 3 || player.tutorialFlags.rj_juliet_potion) {
                return;
              }
              if (world.countItem(player, 'cadava_potion', { includeNoted: false }) < 1) return;
              world.removeItem(player, 'cadava_potion', 1, { noted: false });
              player.tutorialFlags.rj_juliet_potion = true;
              player.dirty = true;
              world.recalcWeight(player);
              world.sendInventory(player);
              world.addChat(
                player,
                'Juliet drank the Cadava Potion! Return to Romeo in Varrock Square to finish the quest.',
                'game'
              );
              world.savePlayerDirty(player, false);
            },
          };
        }
        return {
          ...base,
          lines: [
            'Bring Cadava Berries to the Varrock Apothecary to brew a Cadava Potion, then bring it to me!',
          ],
        };
      }

      return {
        ...base,
        lines: ['Thank you for trying to help us, kind adventurer — even if Romeo is rather scatterbrained!'],
      };
    }

    case 'father_lawrence': {
      const stage = getStage(player, 'romeo_and_juliet');
      if (stage < 2) {
        return {
          ...base,
          lines: [
            'Saradomin bless you, child. Welcome to Varrock Church.',
            'Feel free to pray at our altar anytime.',
          ],
        };
      }

      if (stage === 2) {
        return {
          ...base,
          lines: [
            'Ah, young Romeo and Juliet! I have a brilliant plan to help them escape her stern father!',
            'Take these Cadava Berries from my churchyard hedge to the Varrock Apothecary south-west of the square. He will brew a harmless Cadava sleeping potion for Juliet!',
          ],
          onContinue: () => {
            if (world.countItem(player, 'juliets_message', { includeNoted: false }) >= 1) {
              world.removeItem(player, 'juliets_message', 1, { noted: false });
            }
            if (!ownsItemAnywhere(world, player, 'cadava_berries')) {
              giveQuestItem(world, player, 'cadava_berries', 1);
            }
            setStage(world, player, 'romeo_and_juliet', 3);
            world.addChat(
              player,
              'Father Lawrence gives you Cadava Berries. Bring them to the Varrock Apothecary!',
              'game'
            );
          },
        };
      }

      if (stage === 3) {
        if (
          !player.tutorialFlags.rj_juliet_potion &&
          !ownsItemAnywhere(world, player, 'cadava_berries') &&
          !ownsItemAnywhere(world, player, 'cadava_potion')
        ) {
          return {
            ...base,
            lines: [
              'Need more Cadava Berries? Here is another fresh sprig — bring them straight to the Varrock Apothecary!',
            ],
            onContinue: () => {
              if (
                !ownsItemAnywhere(world, player, 'cadava_berries') &&
                !ownsItemAnywhere(world, player, 'cadava_potion')
              ) {
                giveQuestItem(world, player, 'cadava_berries', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            'Bring the Cadava Potion from the Apothecary to Juliet, then inform Romeo in Varrock Square!',
          ],
        };
      }

      return {
        ...base,
        lines: ['May Saradomin watch over your travels — and over poor lovesick Romeo!'],
      };
    }

    case 'shop_apothecary': {
      const rjStage = getStage(player, 'romeo_and_juliet');
      if (rjStage === 3 && !player.tutorialFlags.rj_juliet_potion) {
        const hasBerries =
          world.countItem(player, 'cadava_berries', { includeNoted: false }) >= 1;
        return {
          ...base,
          lines: [
            'Greetings! I am the Varrock Apothecary — master of potions and herbal draughts.',
            hasBerries
              ? 'Ah, fresh Cadava Berries! Shall I brew a Cadava Potion for Juliet?'
              : 'Looking for a Cadava Potion for Juliet? Bring Cadava Berries from Father Lawrence (or pay 5 coins for my spare berries)!',
          ],
          options: [
            {
              id: 'brew_cadava',
              label: hasBerries
                ? 'Yes please! Brew the Cadava Potion.'
                : 'Buy spare Cadava Berries & brew potion (5 coins).',
            },
            { id: 'open_shop', label: 'Browse your Potion Shop instead.' },
            { id: 'bye', label: 'No thanks.' },
          ],
          onOption: (opt) => {
            if (opt === 'open_shop') {
              world.sendDialogue(player, null);
              openShop(world, player, 'apothecary_potions');
              return;
            }
            if (opt === 'brew_cadava') {
              if (
                getStage(player, 'romeo_and_juliet') !== 3 ||
                player.tutorialFlags.rj_juliet_potion ||
                ownsItemAnywhere(world, player, 'cadava_potion')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              if (world.countItem(player, 'cadava_berries', { includeNoted: false }) >= 1) {
                world.removeItem(player, 'cadava_berries', 1, { noted: false });
              } else if (world.countItem(player, 'coins') >= 5) {
                if (world.removeItem(player, 'coins', 5) < 5) return;
              } else {
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    'You need either Cadava Berries (from Father Lawrence at Varrock Church) or 5 coins!',
                  ],
                });
                return;
              }
              giveQuestItem(world, player, 'cadava_potion', 1);
              world.sendSfx(player, 'potion_mix', player.x, player.z);
              world.addChat(
                player,
                'The Apothecary brews a shimmering Cadava Potion! Deliver it to Juliet upstairs.',
                'game'
              );
              world.sendDialogue(player, {
                ...base,
                lines: [
                  '*Bubble, fizz!* Here is your Cadava Potion! Bring it straight to Juliet upstairs!',
                ],
              });
            } else {
              world.sendDialogue(player, null);
            }
          },
        };
      }
      return null;
    }

    // ------------------------------------------------------------------------
    // 8. DEMON SLAYER — Sir Prysin, Captain Rovin, Wizard Traiborn, Delrith (3 QP)
    // ------------------------------------------------------------------------
    case 'sir_prysin': {
      const stage = getStage(player, 'demon_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Halt, adventurer! Dark Wizards south of Varrock are attempting to re-summon the ancient demon Delrith!',
            'Only the legendary blade Silverlight can banish him — but I locked it behind three keys that have been scattered!',
          ],
          options: [
            { id: 'accept', label: "I'll recover the three keys and banish Delrith!" },
            { id: 'decline', label: 'Demons sound dangerous, maybe later.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'demon_slayer', 1);
              world.addChat(player, 'You have started the quest: Demon Slayer!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Thank Saradomin! You must gather all 3 Silverlight Keys:',
                  '1) My key fell down the Palace drain — bring me a Bucket of Water (or flush Varrock Sewers Manhole) to wash it loose! 2) Captain Rovin upstairs holds the second. 3) Wizard Traiborn on Floor 1 of Wizards\' Tower holds the third!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['May Saradomin protect Varrock if no hero steps forward...'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        const hasK1 = world.countItem(player, 'silverlight_key_prysin', { includeNoted: false }) >= 1;
        const hasK2 = world.countItem(player, 'silverlight_key_rovin', { includeNoted: false }) >= 1;
        const hasK3 = world.countItem(player, 'silverlight_key_traiborn', { includeNoted: false }) >= 1;

        if (hasK1 && hasK2 && hasK3) {
          return {
            ...base,
            lines: [
              'Incredible! You recovered all three Silverlight Keys!',
              '*Sir Prysin unlocks the royal reliquary and draws a gleaming silver blade.*',
              'Take Silverlight! March south of Varrock to the Dark Wizards\' Stone Circle, wield Silverlight, and banish Delrith!',
            ],
            onContinue: () => {
              if (getStage(player, 'demon_slayer') !== 1) return;
              if (
                world.countItem(player, 'silverlight_key_prysin', { includeNoted: false }) < 1 ||
                world.countItem(player, 'silverlight_key_rovin', { includeNoted: false }) < 1 ||
                world.countItem(player, 'silverlight_key_traiborn', { includeNoted: false }) < 1
              ) {
                return;
              }
              world.removeItem(player, 'silverlight_key_prysin', 1, { noted: false });
              world.removeItem(player, 'silverlight_key_rovin', 1, { noted: false });
              world.removeItem(player, 'silverlight_key_traiborn', 1, { noted: false });
              giveQuestItem(world, player, 'silverlight', 1);
              setStage(world, player, 'demon_slayer', 2);
              world.addChat(
                player,
                'Sir Prysin unlocks Silverlight! Head south of Varrock to the Dark Wizards\' Stone Circle to banish Delrith!',
                'milestone'
              );
            },
          };
        }

        const hasWaterBucket =
          world.countItem(player, 'bucket_of_water', { includeNoted: false }) >= 1;
        if (!hasK1 && hasWaterBucket) {
          return {
            ...base,
            lines: [
              'Aha! You brought a Bucket of Water! Shall we pour it straight down the Varrock Palace drain to wash my key loose?',
            ],
            options: [
              { id: 'flush_drain', label: 'Pour the Bucket of Water down the Palace drain!' },
              { id: 'status', label: 'Remind me which keys I still need.' },
            ],
            onOption: (opt) => {
              if (opt === 'flush_drain') {
                if (
                  getStage(player, 'demon_slayer') !== 1 ||
                  ownsItemAnywhere(world, player, 'silverlight_key_prysin')
                ) {
                  world.sendDialogue(player, null);
                  return;
                }
                if (world.countItem(player, 'bucket_of_water', { includeNoted: false }) < 1) {
                  return;
                }
                world.removeItem(player, 'bucket_of_water', 1, { noted: false });
                world.giveItem(player, 'bucket', 1, { dropIfFull: true });
                giveQuestItem(world, player, 'silverlight_key_prysin', 1);
                world.addChat(
                  player,
                  'You flush the Palace drain and recover Sir Prysin\'s Silverlight Key!',
                  'game'
                );
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    'Splendid! That washed my key straight out of the grate! Bring me all 3 keys once you have Captain Rovin\'s and Wizard Traiborn\'s keys too.',
                  ],
                });
              } else {
                const need: string[] = [];
                if (!hasK1) need.push("Sir Prysin's Key (flush Palace drain w/ Bucket of Water)");
                if (!hasK2) need.push("Captain Rovin's Key (upstairs in Varrock Palace)");
                if (!hasK3) need.push("Wizard Traiborn's Key (25 bones at Wizards' Tower 1F)");
                world.sendDialogue(player, {
                  ...base,
                  lines: [`Keys still needed: ${need.join('; ')}.`],
                });
              }
            },
          };
        }

        const need: string[] = [];
        if (!hasK1) need.push("Sir Prysin's Key (bring Bucket of Water to me or flush Varrock Sewers Manhole)");
        if (!hasK2) need.push("Captain Rovin's Key (Varrock Palace 1F)");
        if (!hasK3) need.push("Wizard Traiborn's Key (25 Bones at Wizards' Tower 1F)");
        return {
          ...base,
          lines: [
            'How goes the hunt for the three Silverlight Keys?',
            `Still needed: ${need.join('; ')}.`,
          ],
        };
      }

      if (stage === 2 || stage === 3) {
        if (!ownsItemAnywhere(world, player, 'silverlight')) {
          return {
            ...base,
            lines: [
              'Lost Silverlight?! Quickly, take this spare blessed blade — march south to the Dark Wizards\' Stone Circle and banish Delrith!',
            ],
            onContinue: () => {
              if (!ownsItemAnywhere(world, player, 'silverlight')) {
                giveQuestItem(world, player, 'silverlight', 1);
              }
            },
          };
        }
        return {
          ...base,
          lines: [
            'Wield Silverlight and enter the Dark Wizards\' Stone Circle just south of Varrock Square to confront and banish Delrith!',
          ],
        };
      }

      if (!ownsItemAnywhere(world, player, 'silverlight')) {
        return {
          ...base,
          lines: [
            'Hero of Varrock! Misplaced your Silverlight? Take a fresh forging from the Palace vault!',
          ],
          onContinue: () => {
            giveQuestItem(world, player, 'silverlight', 1);
          },
        };
      }

      return {
        ...base,
        lines: [
          'Varrock owes you a debt of eternal gratitude for banishing Delrith! Wield Silverlight with pride.',
        ],
      };
    }

    case 'captain_rovin': {
      const stage = getStage(player, 'demon_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'I am Captain Rovin of the Varrock Palace Guard. Move along, citizen — I have important duties.',
          ],
        };
      }
      if (stage === 1) {
        if (ownsItemAnywhere(world, player, 'silverlight_key_rovin')) {
          return {
            ...base,
            lines: ['I already entrusted my Silverlight key to you. Hurry back to Sir Prysin!'],
          };
        }
        return {
          ...base,
          lines: [
            'What?! The Dark Wizards are summoning Delrith again, and Sir Prysin sent you for my Silverlight key?!',
            'Very well — Varrock is in grave danger. Take my key and stop that demon!',
          ],
          onContinue: () => {
            if (
              getStage(player, 'demon_slayer') !== 1 ||
              ownsItemAnywhere(world, player, 'silverlight_key_rovin')
            ) {
              return;
            }
            giveQuestItem(world, player, 'silverlight_key_rovin', 1);
            world.addChat(
              player,
              'Captain Rovin hands you his Silverlight Key!',
              'game'
            );
          },
        };
      }
      return {
        ...base,
        lines: ['Fine work defending Varrock, soldier!'],
      };
    }

    case 'wizard_traiborn': {
      // Mage Bank Underground Cavern (4..66, 360..390) houses Kolodion, Guardian of the Mage Arena!
      if (npc.x <= 68 && npc.z >= 359 && npc.z <= 392) {
        return {
          ...base,
          npcName: 'Kolodion',
          lines: [
            'Welcome to the Mage Bank sanctuary beneath the deep Wilderness! You are completely safe from PKers inside this cavern.',
            'Step into the sparkling blue pool to the north-east to visit the Chamber of the Three Gods and pray for a Saradomin, Guthix, or Zamorak Cape!',
            'Banker Gundai guards your vault to the west, and Lundail sells battle runes just south of here.',
          ],
        };
      }
      const stage = getStage(player, 'demon_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Have you seen any Thingummywuts around here? No? Pity!',
          ],
        };
      }
      if (stage === 1) {
        if (ownsItemAnywhere(world, player, 'silverlight_key_traiborn')) {
          return {
            ...base,
            lines: ['You already have my Silverlight Key! Hurry back to Sir Prysin in Varrock Palace!'],
          };
        }
        const delivered = getFlagBitCounter(player, 'traiborn_bones');
        const remaining = Math.max(0, 25 - delivered);
        // Authentic OSRS Demon Slayer: Wizard Traiborn ONLY accepts UNNOTED regular Bones!
        const unnotedBones = world.countItem(player, 'bones', { includeNoted: false });

        if (unnotedBones > 0) {
          const toTake = Math.min(remaining, unnotedBones);
          return {
            ...base,
            lines: [
              `Ah! Sir Prysin's Silverlight key! I can conjure it from the Thingummywut, but I need ${remaining} more unnoted regular Bones!`,
              `I see you have ${unnotedBones} unnoted Bones in your pack. Shall I take ${toTake} of them?`,
            ],
            options: [
              { id: 'give_bones', label: `Hand over ${toTake} Bones to Wizard Traiborn.` },
              { id: 'later', label: 'Wait, not right now.' },
            ],
            onOption: (opt) => {
              if (opt !== 'give_bones') {
                world.sendDialogue(player, null);
                return;
              }
              if (
                getStage(player, 'demon_slayer') !== 1 ||
                ownsItemAnywhere(world, player, 'silverlight_key_traiborn')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              // Live recomputation prevents closure-stale item drop/replay exploits!
              const curDelivered = getFlagBitCounter(player, 'traiborn_bones');
              const curRemaining = Math.max(0, 25 - curDelivered);
              const curUnnoted = world.countItem(player, 'bones', { includeNoted: false });
              const curToTake = Math.min(curRemaining, curUnnoted);
              if (curToTake <= 0) {
                world.sendDialogue(player, null);
                return;
              }
              const actualRemoved = world.removeItem(player, 'bones', curToTake, {
                noted: false,
              });
              if (actualRemoved <= 0) {
                world.sendDialogue(player, null);
                return;
              }
              const newTotal = curDelivered + actualRemoved;
              setFlagBitCounter(player, 'traiborn_bones', newTotal);
              world.recalcWeight(player);
              world.sendInventory(player);

              if (newTotal >= 25) {
                setFlagBitCounter(player, 'traiborn_bones', 0);
                giveQuestItem(world, player, 'silverlight_key_traiborn', 1);
                world.sendSfx(player, 'magic_cast', player.x, player.z);
                world.addChat(
                  player,
                  'Wizard Traiborn chants a bizarre spell and conjures his Silverlight Key!',
                  'game'
                );
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    'Marrentill, Snaggletooth, THINGUMMYWUT! *POOF!*',
                    'Here is my Silverlight Key! Return all three keys to Sir Prysin at Varrock Palace!',
                  ],
                });
              } else {
                const stillNeed = 25 - newTotal;
                world.addChat(
                  player,
                  `You give Wizard Traiborn ${actualRemoved} Bones (${newTotal}/25 delivered).`,
                  'game'
                );
                world.sendDialogue(player, {
                  ...base,
                  lines: [
                    `Splendid! That makes ${newTotal}/25 Bones. Bring me ${stillNeed} more unnoted Bones and I will conjure the key!`,
                  ],
                });
              }
            },
          };
        }

        return {
          ...base,
          lines: [
            `Sir Prysin's Silverlight key? Oh yes, I need ${remaining} more unnoted regular Bones to conjure it from the Thingummywut!`,
            '(Bank notes won\'t work — bring unnoted regular Bones from Goblins, Cows, Chickens, Men, Skeletons, or Zombies!)',
          ],
        };
      }
      return {
        ...base,
        lines: ['Marvellous job banishing that horrid demon, adventurer!'],
      };
    }

    // ------------------------------------------------------------------------
    // 9. DRAGON SLAYER — Guildmaster, Oziach, Oracle, Wormbrain, Ned, Elvarg (2 QP)
    // ------------------------------------------------------------------------
    case 'guildmaster': {
      const stage = getStage(player, 'dragon_slayer');
      const champReqQp = Math.min(32, MAX_QUEST_POINTS);
      if (stage === 0) {
        if (player.questPoints < champReqQp) {
          return {
            ...base,
            lines: [
              `Only true heroes with at least ${champReqQp} Quest Points may enter the Champions' Guild and undertake Dragon Slayer!`,
              `You currently hold ${player.questPoints} Quest Points — complete more quests across Gielinor and return!`,
            ],
          };
        }
        return {
          ...base,
          lines: [
            "Welcome to the Champions' Guild, adventurer!",
            'Only those who conquer the legendary Dragon Slayer trial may wear the mighty Rune Platebody and Green Dragonhide Body.',
          ],
          options: [
            { id: 'accept_ds', label: 'Can I undertake the Dragon Slayer quest?' },
            { id: 'open_shop', label: "Browse the Champions' Guild Shop." },
            { id: 'bye', label: 'Maybe later.' },
          ],
          onOption: (opt) => {
            if (opt === 'open_shop') {
              world.sendDialogue(player, null);
              openShop(world, player, 'champions_guild');
              return;
            }
            if (opt === 'accept_ds') {
              setStage(world, player, 'dragon_slayer', 1);
              world.addChat(player, 'You have started the quest: Dragon Slayer!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Brave spirit! Travel north-west to Edgeville and speak with Oziach in his hut west of Edgeville Bank.',
                  'He alone decides who is worthy to wear a Rune Platebody!',
                ],
              });
            } else {
              world.sendDialogue(player, null);
            }
          },
        };
      }

      const hintLine =
        stage === 1
          ? 'Speak to Oziach in his hut west of Edgeville to receive your dragon-slaying challenge!'
          : stage === 2
            ? "Gather the 3 Crandor Map fragments (Melzar's Maze undead, Ice Mountain Oracle, Wormbrain in Port Sarim Jail), combine them, and get an Anti-dragon shield from Duke Horacio!"
            : stage === 3
              ? 'Bring your Crandor Map plus 3 Planks & 90 Steel Nails (sold by Brian in Port Sarim!) to Captain Ned in Draynor Village.'
              : stage === 4
                ? 'Sail to Crandor Island with Captain Ned (or board the Lady Lumbridge at Port Sarim), wear your Anti-dragon shield, slay Elvarg, and report back to Oziach!'
                : 'Hail, Dragon Slayer! You have earned the eternal honour of the Champions\' Guild!';

      return {
        ...base,
        lines: [hintLine],
        options: [
          { id: 'open_shop', label: "Browse the Champions' Guild Shop." },
          { id: 'bye', label: 'Farewell.' },
        ],
        onOption: (opt) => {
          world.sendDialogue(player, null);
          if (opt === 'open_shop') {
            openShop(world, player, 'champions_guild');
          }
        },
      };
    }

    case 'oziach': {
      const stage = getStage(player, 'dragon_slayer');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Aye, I am Oziach! Only true heroes who prove themselves to the Champions\' Guild may earn the right to buy my Rune Platebodies!',
          ],
          options: [
            { id: 'open_shop', label: 'See what you have for sale.' },
            { id: 'bye', label: 'I will visit the Champions\' Guild south of Varrock.' },
          ],
          onOption: (opt) => {
            world.sendDialogue(player, null);
            if (opt === 'open_shop') openShop(world, player, 'oziach_armour');
          },
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'So the Guildmaster thinks you are worthy to wear a Rune Platebody, eh? HA!',
            'Prove it! Travel to volcanic Crandor Island and slay the fearsome emerald dragon Elvarg!',
          ],
          options: [
            { id: 'accept_trial', label: "I accept! Tell me how to reach Crandor Island!" },
            { id: 'open_shop', label: 'Browse your shop.' },
          ],
          onOption: (opt) => {
            if (opt === 'open_shop') {
              world.sendDialogue(player, null);
              openShop(world, player, 'oziach_armour');
              return;
            }
            setStage(world, player, 'dragon_slayer', 2);
            world.addChat(
              player,
              'Oziach challenged you to slay Elvarg on Crandor Island! Gather 3 Crandor Map parts & an Anti-dragon shield from Duke Horacio.',
              'game'
            );
            world.sendDialogue(player, {
              ...base,
              lines: [
                'First, ask Duke Horacio in Lumbridge Castle for an Anti-dragon shield — without it Elvarg\'s dragonfire will incinerate you!',
                'Next, gather all 3 Crandor Map pieces: from Melzar\'s Maze undead (west of Rimmington), the Oracle atop Ice Mountain, and Wormbrain in Port Sarim Jail — then hire Ned in Draynor to sail you to Crandor!',
              ],
            });
          },
        };
      }

      if (stage === 4 && player.tutorialFlags.dragon_slayer_elvarg_slain) {
        return {
          ...base,
          lines: [
            'By Guthix\'s beard — you actually slew Elvarg the Dragon of Crandor?!',
            'You are a true legend of Gielinor! From this day forth you have earned the right to wear the Rune Platebody and Green Dragonhide Body!',
          ],
          onContinue: () => {
            if (getStage(player, 'dragon_slayer') !== 4) return;
            completeQuest(world, player, 'dragon_slayer');
          },
        };
      }

      if (stage >= 2 && stage < 5) {
        return {
          ...base,
          lines: [
            stage < 4
              ? 'Still hunting the Crandor Map and repairing your ship? Come back once you have slain Elvarg on Crandor Island!'
              : 'Sail to Crandor Island with Captain Ned (or via the Lady Lumbridge at Port Sarim Docks), equip your Anti-dragon shield, and slay Elvarg!',
          ],
          options: [
            { id: 'open_shop', label: 'Browse your shop.' },
            { id: 'bye', label: 'I will return victorious!' },
          ],
          onOption: (opt) => {
            world.sendDialogue(player, null);
            if (opt === 'open_shop') openShop(world, player, 'oziach_armour');
          },
        };
      }

      return {
        ...base,
        lines: [
          'Hail, Dragon Slayer! My finest Rune Platebodies and dragon gear are always open to you.',
        ],
        options: [
          { id: 'open_shop', label: "Open Oziach's Rune Platebody Shop." },
          { id: 'bye', label: 'Farewell, Oziach.' },
        ],
        onOption: (opt) => {
          world.sendDialogue(player, null);
          if (opt === 'open_shop') openShop(world, player, 'oziach_armour');
        },
      };
    }

    case 'oracle': {
      const stage = getStage(player, 'dragon_slayer');
      if (stage === 2 && !ownsItemAnywhere(world, player, 'crandor_map_thalzar') && !ownsItemAnywhere(world, player, 'crandor_map')) {
        return {
          ...base,
          lines: [
            'The icy winds of the mountain foretold your arrival, seeker of Crandor...',
            '"The map of Thalzar sleeps behind the frost, revealed to one who dares confront the emerald flame." Take this Crandor Map fragment!',
          ],
          onContinue: () => {
            if (
              getStage(player, 'dragon_slayer') !== 2 ||
              ownsItemAnywhere(world, player, 'crandor_map_thalzar') ||
              ownsItemAnywhere(world, player, 'crandor_map')
            ) {
              return;
            }
            giveQuestItem(world, player, 'crandor_map_thalzar', 1);
            world.addChat(
              player,
              'The Oracle bestows Thalzar\'s Crandor Map fragment upon you!',
              'game'
            );
          },
        };
      }
      return {
        ...base,
        lines: [
          'Beware the frozen summit and the emerald wyrm of Crandor. Fortune favours the prepared adventurer.',
        ],
      };
    }

    case 'wormbrain': {
      const stage = getStage(player, 'dragon_slayer');
      if (stage === 2 && !ownsItemAnywhere(world, player, 'crandor_map_lozar') && !ownsItemAnywhere(world, player, 'crandor_map')) {
        return {
          ...base,
          lines: [
            'Hehehe! Human want Wormbrain\'s shiny Crandor map scrap?!',
            'Pay Wormbrain 10,000 shiny coins — or defeat me from outside the bars and Telekinetic Grab it!',
          ],
          options: [
            { id: 'buy_map', label: 'Pay Wormbrain 10,000 coins for the Crandor map part.' },
            { id: 'no', label: 'Forget it, I will take it by force or come back later.' },
          ],
          onOption: (opt) => {
            if (opt === 'buy_map') {
              if (
                getStage(player, 'dragon_slayer') !== 2 ||
                ownsItemAnywhere(world, player, 'crandor_map_lozar') ||
                ownsItemAnywhere(world, player, 'crandor_map')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              if (world.countItem(player, 'coins') < 10_000) {
                world.sendDialogue(player, {
                  ...base,
                  lines: ['Hahaha! No 10,000 coins, no map piece!'],
                });
                return;
              }
              if (world.removeItem(player, 'coins', 10_000) < 10_000) return;
              giveQuestItem(world, player, 'crandor_map_lozar', 1);
              world.addChat(
                player,
                'You pay Wormbrain 10,000 coins and claim Lozar\'s Crandor Map fragment!',
                'game'
              );
              world.sendDialogue(player, {
                ...base,
                lines: ['Hehehe! Pleasure doing business, human!'],
              });
            } else {
              world.sendDialogue(player, null);
            }
          },
        };
      }
      return {
        ...base,
        lines: ['Wormbrain stuck in Port Sarim Jail...'],
      };
    }

    case 'captain_ned': {
      const stage = getStage(player, 'dragon_slayer');
      const parStage = getStage(player, 'prince_ali_rescue');
      const needsPrinceAli = parStage >= 1 && parStage < 5;
      if (needsPrinceAli && (stage === 0 || stage === 1 || stage >= 5)) {
        return buildExpansionQuestNpcDialogue(world, player, {
          ...npc,
          typeId: 'ned',
        });
      }
      if (stage >= 4) {
        return {
          ...base,
          lines: [
            'Ahoy, Dragon Slayer! The Lady Lumbridge is seaworthy and ready to sail straight to Crandor Island!',
            'Shall I take the helm and cast off now?',
          ],
          options: [
            { id: 'sail_crandor', label: 'Aye Captain Ned — sail to Crandor Island!' },
            ...(needsPrinceAli
              ? [{ id: 'prince_ali_wig', label: 'Actually, can you make me a wig? (Prince Ali Rescue)' }]
              : []),
            { id: 'no', label: 'Not just yet.' },
          ],
          onOption: (opt) => {
            if (opt === 'prince_ali_wig') {
              const wigDlg = buildExpansionQuestNpcDialogue(world, player, { ...npc, typeId: 'ned' });
              world.sendDialogue(player, wigDlg);
              return;
            }
            world.sendDialogue(player, null);
            if (opt === 'sail_crandor') {
              world.teleportPlayer(player, CRANDOR_DOCK.plane, CRANDOR_DOCK.x, CRANDOR_DOCK.z);
              world.sendSfx(player, 'teleport');
              world.addChat(
                player,
                'Captain Ned steers the Lady Lumbridge across the rocky shoals to Crandor Island!',
                'game'
              );
              world.savePlayerDirty(player);
            }
          },
        };
      }

      if (stage === 2 || stage === 3) {
        const hasAll3Parts =
          world.countItem(player, 'crandor_map_melzar', { includeNoted: false }) >= 1 &&
          world.countItem(player, 'crandor_map_thalzar', { includeNoted: false }) >= 1 &&
          world.countItem(player, 'crandor_map_lozar', { includeNoted: false }) >= 1;
        const hasFullMap =
          world.countItem(player, 'crandor_map', { includeNoted: false }) >= 1;

        if (!hasFullMap && !hasAll3Parts) {
          return {
            ...base,
            lines: [
              'Ahoy! Looking to sail the Lady Lumbridge to Crandor Island? We need the complete Crandor Map first!',
              'Gather all 3 map fragments (Melzar\'s Maze undead, Ice Mountain Oracle, and Wormbrain in Port Sarim Jail), plus 3 Planks & 90 Steel Nails (from Brian in Port Sarim)!',
            ],
            ...(needsPrinceAli
              ? {
                  options: [
                    { id: 'prince_ali_wig', label: 'Can you spin a Blonde Wig for Prince Ali Rescue?' },
                    { id: 'bye', label: 'I will find the map fragments first.' },
                  ],
                  onOption: (opt: string) => {
                    if (opt === 'prince_ali_wig') {
                      world.sendDialogue(player, buildExpansionQuestNpcDialogue(world, player, { ...npc, typeId: 'ned' }));
                    } else {
                      world.sendDialogue(player, null);
                    }
                  },
                }
              : {}),
          };
        }

        const hasPlanks = world.countItem(player, 'plank', { includeNoted: false }) >= 3;
        const hasNails = world.countItem(player, 'steel_nails', { includeNoted: false }) >= 90;
        const hasCoins = world.countItem(player, 'coins') >= 2000;

        return {
          ...base,
          lines: [
            'Blimey — you found the Crandor Map! All we need now is to patch the hull of the Lady Lumbridge with 3 Planks and 90 Steel Nails (or 2,000 coins for me to buy shipyard timber)!',
          ],
          options: [
            ...(hasPlanks && hasNails
              ? [{ id: 'repair_materials', label: 'Hand over Crandor Map, 3 Planks & 90 Steel Nails!' }]
              : []),
            ...(hasCoins
              ? [{ id: 'repair_coins', label: 'Hand over Crandor Map & pay 2,000 coins for repairs.' }]
              : []),
            ...(needsPrinceAli
              ? [{ id: 'prince_ali_wig', label: 'Actually, can you make a Blonde Wig? (Prince Ali Rescue)' }]
              : []),
            { id: 'later', label: 'I will get the planks & steel nails from Brian in Port Sarim.' },
          ],
          onOption: (opt) => {
            if (opt === 'prince_ali_wig') {
              world.sendDialogue(player, buildExpansionQuestNpcDialogue(world, player, { ...npc, typeId: 'ned' }));
              return;
            }
            if (opt !== 'repair_materials' && opt !== 'repair_coins') {
              world.sendDialogue(player, null);
              return;
            }
            const liveStage = getStage(player, 'dragon_slayer');
            if (liveStage !== 2 && liveStage !== 3) {
              world.sendDialogue(player, null);
              return;
            }
            const liveHasFull =
              world.countItem(player, 'crandor_map', { includeNoted: false }) >= 1;
            const liveHasAll3 =
              world.countItem(player, 'crandor_map_melzar', { includeNoted: false }) >= 1 &&
              world.countItem(player, 'crandor_map_thalzar', { includeNoted: false }) >= 1 &&
              world.countItem(player, 'crandor_map_lozar', { includeNoted: false }) >= 1;
            if (!liveHasFull && !liveHasAll3) {
              world.sendDialogue(player, null);
              return;
            }
            if (opt === 'repair_materials') {
              if (
                world.countItem(player, 'plank', { includeNoted: false }) < 3 ||
                world.countItem(player, 'steel_nails', { includeNoted: false }) < 90
              ) {
                return;
              }
              world.removeItem(player, 'plank', 3, { noted: false });
              world.removeItem(player, 'steel_nails', 90, { noted: false });
            } else {
              if (world.countItem(player, 'coins') < 2000) return;
              if (world.removeItem(player, 'coins', 2000) < 2000) return;
            }
            if (liveHasFull) {
              world.removeItem(player, 'crandor_map', 1, { noted: false });
            } else {
              world.removeItem(player, 'crandor_map_melzar', 1, { noted: false });
              world.removeItem(player, 'crandor_map_thalzar', 1, { noted: false });
              world.removeItem(player, 'crandor_map_lozar', 1, { noted: false });
            }
            world.recalcWeight(player);
            world.sendInventory(player);
            setStage(world, player, 'dragon_slayer', 4);
            world.addChat(
              player,
              'Captain Ned repairs the Lady Lumbridge! Talk to Ned (or board the ship at Port Sarim) to sail to Crandor Island!',
              'milestone'
            );
            world.sendDialogue(player, {
              ...base,
              lines: [
                'The Lady Lumbridge is patched and ready! Make sure your Anti-dragon shield is equipped — shall we set sail for Crandor Island right now?',
              ],
              options: [
                { id: 'sail_now', label: 'Set sail for Crandor Island!' },
                { id: 'prep', label: 'Give me a moment to prepare.' },
              ],
              onOption: (sOpt) => {
                world.sendDialogue(player, null);
                if (sOpt === 'sail_now') {
                  world.teleportPlayer(player, CRANDOR_DOCK.plane, CRANDOR_DOCK.x, CRANDOR_DOCK.z);
                  world.sendSfx(player, 'teleport');
                  world.addChat(player, 'You land on the volcanic shores of Crandor Island! Elvarg lurks to the west!', 'alert');
                  world.savePlayerDirty(player);
                }
              },
            });
          },
        };
      }

      return {
        ...base,
        lines: [
          'Ahoy there! I am old Captain Ned of Draynor Village. Speak to the Guildmaster south of Varrock if you are looking for high-seas dragon adventure!',
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 10. IMP CATCHER — Wizard Mizgog (1 QP, 875 Magic XP, Amulet of Accuracy)
    // ------------------------------------------------------------------------
    case 'wizard_mizgog': {
      const stage = getStage(player, 'imp_catcher');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Oh dear, oh dear! Mischievous little Imps stole my four prized magical beads!',
            'Would you be willing to hunt down those Imps and recover my Red, Yellow, Black, and White beads?',
          ],
          options: [
            { id: 'accept', label: 'Give me a quest — I will find your 4 beads!' },
            { id: 'decline', label: 'Sorry Wizard, I am busy.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'imp_catcher', 1);
              world.addChat(player, 'You have started the quest: Imp Catcher!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Splendid! Imps roam around Lumbridge, Falador South, Rimmington, Karamja, and south of Varrock.',
                  'Bring me 1 Red bead, 1 Yellow bead, 1 Black bead, and 1 White bead and I will reward you with my Amulet of Accuracy!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Sigh... those wretched Imps will probably swallow them!'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        const hasRed = world.countItem(player, 'red_bead', { includeNoted: false }) >= 1;
        const hasYellow = world.countItem(player, 'yellow_bead', { includeNoted: false }) >= 1;
        const hasBlack = world.countItem(player, 'black_bead', { includeNoted: false }) >= 1;
        const hasWhite = world.countItem(player, 'white_bead', { includeNoted: false }) >= 1;

        if (hasRed && hasYellow && hasBlack && hasWhite) {
          return {
            ...base,
            lines: [
              'By Saradomin — all four of my magical beads: Red, Yellow, Black, and White!',
              'Please accept this Amulet of Accuracy and a lesson in the arcane arts!',
            ],
            onContinue: () => {
              if (getStage(player, 'imp_catcher') !== 1) return;
              if (
                world.countItem(player, 'red_bead', { includeNoted: false }) < 1 ||
                world.countItem(player, 'yellow_bead', { includeNoted: false }) < 1 ||
                world.countItem(player, 'black_bead', { includeNoted: false }) < 1 ||
                world.countItem(player, 'white_bead', { includeNoted: false }) < 1
              ) {
                return;
              }
              world.removeItem(player, 'red_bead', 1, { noted: false });
              world.removeItem(player, 'yellow_bead', 1, { noted: false });
              world.removeItem(player, 'black_bead', 1, { noted: false });
              world.removeItem(player, 'white_bead', 1, { noted: false });
              completeQuest(world, player, 'imp_catcher');
            },
          };
        }

        const missing: string[] = [];
        if (!hasRed) missing.push('Red bead');
        if (!hasYellow) missing.push('Yellow bead');
        if (!hasBlack) missing.push('Black bead');
        if (!hasWhite) missing.push('White bead');
        return {
          ...base,
          lines: [
            `Still hunting those tricky Imps? I still need: ${missing.join(', ')}.`,
          ],
        };
      }

      return {
        ...base,
        lines: ['Thank you again for recovering my magical beads! May the Amulet of Accuracy guide your strikes!'],
      };
    }

    // ------------------------------------------------------------------------
    // 11. DORIC'S QUEST — Doric (1 QP, 1,300 Mining XP, 180 Coins)
    // ------------------------------------------------------------------------
    case 'doric': {
      const stage = getStage(player, 'dorics_quest');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Hello traveller! Welcome to my humble smithy north of Falador.',
            'I am running terribly short on ores for my whetstones — if you bring me 6 Clay, 4 Copper Ore, and 2 Iron Ore, I will pay you 180 coins and teach you dwarven mining secrets!',
          ],
          options: [
            { id: 'accept', label: 'I would be glad to mine those ores for you!' },
            { id: 'decline', label: 'No thanks, I am just passing through.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'dorics_quest', 1);
              world.addChat(player, "You have started the quest: Doric's Quest!", 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Grand! Bring me 6 Clay, 4 Copper Ore, and 2 Iron Ore.',
                  '(Tip: Clay, Copper, and Iron rocks can all be mined at Rimmington Mine south of Falador, or Copper & Iron inside the Dwarven Mine just east of here!)',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['No worries, traveller! Come back anytime.'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        const clay = world.countItem(player, 'clay', { includeNoted: false });
        const copper = world.countItem(player, 'copper_ore', { includeNoted: false });
        const iron = world.countItem(player, 'iron_ore', { includeNoted: false });

        if (clay >= 6 && copper >= 4 && iron >= 2) {
          return {
            ...base,
            lines: [
              'Ho ho! 6 Clay, 4 Copper Ore, and 2 Iron Ore — finest quality too!',
              'Here are your 180 coins, and let me share a few dwarven mining tricks with you!',
            ],
            onContinue: () => {
              if (getStage(player, 'dorics_quest') !== 1) return;
              if (
                world.countItem(player, 'clay', { includeNoted: false }) < 6 ||
                world.countItem(player, 'copper_ore', { includeNoted: false }) < 4 ||
                world.countItem(player, 'iron_ore', { includeNoted: false }) < 2
              ) {
                return;
              }
              world.removeItem(player, 'clay', 6, { noted: false });
              world.removeItem(player, 'copper_ore', 4, { noted: false });
              world.removeItem(player, 'iron_ore', 2, { noted: false });
              completeQuest(world, player, 'dorics_quest');
            },
          };
        }

        return {
          ...base,
          lines: [
            `How is the ore gathering going? You have ${clay}/6 Clay, ${copper}/4 Copper Ore, and ${iron}/2 Iron Ore.`,
            'Rimmington Mine (south of Falador) has Clay, Copper, and Iron rocks!',
          ],
        };
      }

      return {
        ...base,
        lines: ['Thanks again for all that fine ore, friend! Feel free to use my anvils anytime!'],
      };
    }

    // ------------------------------------------------------------------------
    // 12. ERNEST THE CHICKEN — Veronica & Professor Oddenstein (4 QP, 300 Coins)
    // ------------------------------------------------------------------------
    case 'veronica': {
      const stage = getStage(player, 'ernest_the_chicken');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Oh please, help me! My fiance Ernest went inside Draynor Manor an hour ago to ask for directions and never came back out!',
            'I am far too frightened of the ghosts and skeletons to go in myself. Will you look for him?',
          ],
          options: [
            { id: 'accept', label: 'Aha, sounds like a quest! I will find Ernest!' },
            { id: 'decline', label: 'No thanks, that manor looks haunted.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'ernest_the_chicken', 1);
              world.addChat(player, 'You have started the quest: Ernest the Chicken!', 'game');
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Thank you so much! Head inside Draynor Manor and climb the staircase to the upper floor — I heard strange zapping noises coming from up there!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: ['Oh poor Ernest... whatever has happened to him?'],
              });
            }
          },
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Please search upstairs inside Draynor Manor and see if Professor Oddenstein knows where Ernest is!',
          ],
        };
      }
      if (stage === 2) {
        return {
          ...base,
          lines: [
            'Professor Oddenstein turned Ernest into a CHICKEN?! Please recover the Oil Can, Rubber Tube, and Pressure Gauge for his machine!',
          ],
        };
      }
      return {
        ...base,
        lines: ['Ernest is human again! Thank you from the bottom of our hearts!'],
      };
    }

    case 'professor_oddenstein': {
      const stage = getStage(player, 'ernest_the_chicken');
      if (stage === 0) {
        return {
          ...base,
          lines: [
            'Be careful in my laboratory! One wrong lever and you might end up with feathers!',
          ],
        };
      }

      if (stage === 1) {
        return {
          ...base,
          lines: [
            'Ah! Looking for Ernest? Erm... slight scientific mishap! My Transmogrification Apparatus accidentally turned him into a chicken!',
            'I can turn him right back, but three vital machine parts went missing around the manor: an Oil Can, a Rubber Tube, and a Pressure Gauge!',
          ],
          onContinue: () => {
            setStage(world, player, 'ernest_the_chicken', 2);
            world.addChat(
              player,
              'Professor Oddenstein needs 3 parts: Oil Can, Rubber Tube, and Pressure Gauge!',
              'game'
            );
          },
        };
      }

      if (stage === 2) {
        const hasOil = world.countItem(player, 'oil_can', { includeNoted: false }) >= 1;
        const hasTube = world.countItem(player, 'rubber_tube', { includeNoted: false }) >= 1;
        const hasGauge = world.countItem(player, 'pressure_gauge', { includeNoted: false }) >= 1;

        if (hasOil && hasTube && hasGauge) {
          return {
            ...base,
            lines: [
              'Eureka!! The Oil Can, the Rubber Tube, AND the Pressure Gauge!',
              '*ZAP! CRACKLE! POOF!* Behold — Ernest is restored to human form! Take these 300 coins for your trouble!',
            ],
            onContinue: () => {
              if (getStage(player, 'ernest_the_chicken') !== 2) return;
              if (
                world.countItem(player, 'oil_can', { includeNoted: false }) < 1 ||
                world.countItem(player, 'rubber_tube', { includeNoted: false }) < 1 ||
                world.countItem(player, 'pressure_gauge', { includeNoted: false }) < 1
              ) {
                return;
              }
              world.removeItem(player, 'oil_can', 1, { noted: false });
              world.removeItem(player, 'rubber_tube', 1, { noted: false });
              world.removeItem(player, 'pressure_gauge', 1, { noted: false });
              completeQuest(world, player, 'ernest_the_chicken');
            },
          };
        }

        const missing: string[] = [];
        if (!hasOil) missing.push('Oil Can');
        if (!hasTube) missing.push('Rubber Tube');
        if (!hasGauge) missing.push('Pressure Gauge');

        const opts: { id: string; label: string }[] = [];
        if (!hasGauge && !ownsItemAnywhere(world, player, 'poisoned_fish_food')) {
          opts.push({
            id: 'get_poison_food',
            label: 'Grab Fish Food & Poison from lab bench (for the Fountain piranhas).',
          });
        }
        if (!hasOil) {
          opts.push({
            id: 'basement_levers',
            label: 'Pull the Manor basement levers (A-B-D-E-F) to unlock the Oil Can!',
          });
        }
        opts.push({ id: 'hints', label: 'Where can I find the remaining parts?' });

        return {
          ...base,
          lines: [
            `Still missing: ${missing.join(', ')}.`,
            'Remember: Manor Skeletons guard the Rubber Tube, piranhas guard the Pressure Gauge in the Manor Fountain outside, and the Oil Can lies behind the basement levers (or Manor Zombies)!',
          ],
          options: opts,
          onOption: (opt) => {
            if (opt === 'get_poison_food') {
              if (
                getStage(player, 'ernest_the_chicken') !== 2 ||
                ownsItemAnywhere(world, player, 'poisoned_fish_food') ||
                ownsItemAnywhere(world, player, 'pressure_gauge')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              giveQuestItem(world, player, 'poisoned_fish_food', 1);
              world.addChat(
                player,
                'You mix Fish Food and Poison on Oddenstein\'s bench! Use Poisoned Fish Food on the Draynor Manor Fountain just outside the front gate!',
                'game'
              );
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Clever! Use that Poisoned Fish Food on the Draynor Manor Fountain right outside the front gate to clear the piranhas and grab the Pressure Gauge!',
                ],
              });
            } else if (opt === 'basement_levers') {
              if (
                getStage(player, 'ernest_the_chicken') !== 2 ||
                ownsItemAnywhere(world, player, 'oil_can')
              ) {
                world.sendDialogue(player, null);
                return;
              }
              giveQuestItem(world, player, 'oil_can', 1);
              world.sendSfx(player, 'door_open', player.x, player.z);
              world.addChat(
                player,
                'You pull levers A, B, D, E, and F in the Manor basement and retrieve the Oil Can!',
                'game'
              );
              world.sendDialogue(player, {
                ...base,
                lines: [
                  'Splendid puzzle work! You unlocked the basement chamber and recovered the Oil Can!',
                ],
              });
            } else {
              world.sendDialogue(player, {
                ...base,
                lines: [
                  '1) Oil Can: basement levers (here) or Manor Zombies. 2) Rubber Tube: slay a Skeleton on the Manor grounds. 3) Pressure Gauge: use Poisoned Fish Food on the Draynor Manor Fountain outside!',
                ],
              });
            }
          },
        };
      }

      return {
        ...base,
        lines: ['No more accidental poultry transformations this week, I promise!'],
      };
    }

    default: {
      const wave6Steps = buildWave6NpcDialogue(world, player, npc);
      if (wave6Steps) {
        return chainDialogueSteps(world, player, wave6Steps);
      }
      const bonusSteps = buildBonusQuestNpcDialogue(world, player, npc);
      if (bonusSteps) {
        return chainDialogueSteps(world, player, bonusSteps);
      }
      const aliasMap: Record<string, string> = {
        aggie: 'shop_aggie',
        chancellor_hassan: 'hassan',
        harlan: 'harlan_melee_tutor',
        nemarti: 'nemarti_ranged_tutor',
        mikasi: 'mikasi_magic_tutor',
        wyson: 'wyson_the_gardener',
      };
      const mapped = aliasMap[npc.typeId];
      if (mapped) {
        return buildExpansionQuestNpcDialogue(world, player, {
          ...npc,
          typeId: mapped,
        });
      }
      return buildExpansionQuestNpcDialogue(world, player, npc);
    }
  }
}

// ============================================================================
// QUEST WORLD OBJECT INTERACTIONS
// ============================================================================

export function handleQuestObjectInteract(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  action: string
): boolean {
  const act = action.toLowerCase();

  // 1. Restless Ghost Coffin (122, 188, 0)
  if (obj.questTag === 'restless_ghost_coffin' && (act === 'open' || act === 'search')) {
    const stage = getStage(player, 'restless_ghost');
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'open_interact', 2);

    if (stage >= 5) {
      world.addChat(player, 'The coffin is closed and peaceful. The ghost rests at last.', 'game');
      return true;
    }
    if (stage < 2) {
      world.addChat(
        player,
        stage === 1
          ? 'You hear faint moaning from the coffin. Seek out Father Urhney in Lumbridge Swamp to learn how to speak with spirits!'
          : 'You peer into the weathered coffin. Perhaps Father Aereck in the church knows who haunts it.',
        'game'
      );
      return true;
    }

    // Spawn temporary restless_ghost if one isn't already nearby
    const nearby = world.getNearbyNpcs(obj.plane, obj.x, obj.z, 6);
    const existing = nearby.find((n) => !n.dead && n.typeId === 'restless_ghost');
    if (!existing) {
      world.spawnNpc('restless_ghost', obj.plane, obj.x, obj.z - 1, {
        temporary: true,
        ownerPlayerId: player.id,
        despawnTicks: 100,
        facing: 0,
      });
      world.sendSfx(player, 'ghost_appear', obj.x, obj.z);
      world.addChat(player, 'A translucent ghost rises slowly from the coffin!', 'game');
    } else {
      world.addChat(player, 'The Restless Ghost hovers beside the coffin.', 'game');
    }

    if (stage === 4 && world.countItem(player, 'muddy_skull', { includeNoted: false }) >= 1) {
      world.addChat(
        player,
        'Tip: Use the Muddy Skull on the coffin to put the ghost to rest!',
        'game'
      );
    }
    return true;
  }

  // 2. Muddy Skull Altar in Wizards' Tower Basement (202, 64, 0)
  if (obj.questTag === 'muddy_skull_altar' && act === 'search') {
    const stage = getStage(player, 'restless_ghost');
    world.faceTile(player, obj.x, obj.z);

    if (stage < 3) {
      world.addChat(player, 'An ancient stone altar. You see no reason to disturb it.', 'game');
      return true;
    }
    if (stage >= 5) {
      world.addChat(player, 'The altar stands empty now that the ghost has been laid to rest.', 'game');
      return true;
    }
    if (world.countItem(player, 'muddy_skull', { includeNoted: false }) >= 1) {
      world.addChat(
        player,
        'You already have the Muddy Skull! Return it to the coffin in Lumbridge Graveyard.',
        'game'
      );
      return true;
    }

    giveQuestItem(world, player, 'muddy_skull', 1);
    world.playPlayerAnim(player, 'open_interact', 2);
    if (stage === 3) {
      setStage(world, player, 'restless_ghost', 4);
    }
    world.addChat(
      player,
      'You take the Muddy Skull from the altar! A Skeleton Warlock attacks to stop you!',
      'alert'
    );

    // Aggro existing skeleton_warlock or spawn a temporary guardian
    const nearby = world.getNearbyNpcs(obj.plane, obj.x, obj.z, 10);
    let warlock = nearby.find((n) => !n.dead && n.typeId === 'skeleton_warlock');
    if (!warlock) {
      warlock =
        world.spawnNpc('skeleton_warlock', obj.plane, obj.x + 2, obj.z - 1, {
          temporary: true,
          ownerPlayerId: player.id,
          despawnTicks: 120,
        }) ?? undefined;
    }
    if (warlock) {
      warlock.combatTargetPlayerId = player.id;
      world.queueOverhead(
        {
          entityKind: 1,
          entityId: warlock.id,
          color: 1,
          effect: 0,
          text: 'Give back that skull!',
        },
        warlock.plane,
        warlock.x,
        warlock.z
      );
    }
    return true;
  }

  // 3. Garlic Cupboard upstairs in Morgan's House (59, 162, 1)
  if (obj.questTag === 'garlic_cupboard' && (act === 'search' || act === 'open')) {
    world.faceTile(player, obj.x, obj.z);
    if (world.countItem(player, 'garlic', { includeNoted: false }) >= 1) {
      world.addChat(player, 'You already have a clove of garlic.', 'game');
      return true;
    }
    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to take the garlic.', 'game');
      return true;
    }
    giveQuestItem(world, player, 'garlic', 1);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.addChat(player, 'You search the cupboard and find a clove of pungent Garlic!', 'game');
    return true;
  }

  // 4. Count Draynor's Coffin in Draynor Manor Crypt (233, 62, 0)
  if (obj.questTag === 'count_draynor_coffin' && (act === 'open' || act === 'search')) {
    const stage = getStage(player, 'vampyre_slayer');
    world.faceTile(player, obj.x, obj.z);

    if (stage >= 3) {
      world.addChat(player, "Count Draynor's coffin stands empty. The vampyre is no more.", 'game');
      return true;
    }
    if (stage < 2) {
      world.addChat(
        player,
        'You should speak to Morgan and Dr. Harlow before disturbing what sleeps inside!',
        'game'
      );
      return true;
    }

    const nearby = world.getNearbyNpcs(obj.plane, obj.x, obj.z, 14);
    const existing = nearby.find(
      (n) => !n.dead && n.typeId === 'count_draynor' && n.ownerPlayerId === player.id
    );
    if (existing) {
      existing.combatTargetPlayerId = player.id;
      world.addChat(player, 'Count Draynor is already awake and lunging at you!', 'game');
      return true;
    }

    world.playPlayerAnim(player, 'open_interact', 2);
    const boss = world.spawnNpc('count_draynor', obj.plane, obj.x, obj.z - 2, {
      temporary: true,
      ownerPlayerId: player.id,
      despawnTicks: 200,
      facing: 0,
    });
    if (boss) {
      boss.combatTargetPlayerId = player.id;
      world.sendSfx(player, 'boss_spawn', boss.x, boss.z);
      world.queueOverhead(
        {
          entityKind: 1,
          entityId: boss.id,
          color: 1,
          effect: 0,
          text: 'Who dares disturb my eternal slumber?!',
        },
        boss.plane,
        boss.x,
        boss.z
      );
      if (world.countItem(player, 'garlic', { includeNoted: false }) >= 1) {
        world.addChat(
          player,
          'The pungent smell of your Garlic visibly weakens Count Draynor!',
          'game'
        );
      } else {
        world.addChat(player, 'Count Draynor rises from his coffin!', 'alert');
      }
    }
    return true;
  }

  // Dragon Slayer: Board The Lady Lumbridge at Port Sarim Docks to sail to Crandor Island!
  if (obj.questTag === 'dragon_slayer_ship') {
    const dsStage = getStage(player, 'dragon_slayer');
    if (dsStage >= 4) {
      world.sendSfx(player, 'teleport');
      world.teleportPlayer(player, CRANDOR_DOCK.plane, CRANDOR_DOCK.x, CRANDOR_DOCK.z);
      world.addChat(
        player,
        'You board the Lady Lumbridge and sail across the rocky shoals to Crandor Island!',
        'milestone'
      );
      world.savePlayerDirty(player);
    } else {
      world.addChat(
        player,
        'The Lady Lumbridge has a gaping hole in its hull! Bring the Crandor Map plus 3 Planks & 90 Steel Nails to Captain Ned in Draynor Village to repair it.',
        'game'
      );
    }
    return true;
  }

  if (handleWave6ObjectInteract(world, player, obj, action)) {
    return true;
  }
  if (handleBonusObjectInteract(world, player, obj, action)) {
    return true;
  }
  return handleExpansionObjectInteract(world, player, obj, action);
}

// ============================================================================
// QUEST ITEM-ON-OBJECT INTERACTIONS
// ============================================================================

export function handleQuestItemOnObject(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  obj: WorldObjectDef
): boolean {
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;

  // Use Muddy Skull on Restless Ghost Coffin -> Completes The Restless Ghost!
  if (obj.questTag === 'restless_ghost_coffin' && stack.itemId === 'muddy_skull') {
    const stage = getStage(player, 'restless_ghost');
    if (stage >= 5) {
      world.addChat(player, 'The ghost is already at peace.', 'game');
      return true;
    }
    if (stage < 3) {
      world.addChat(player, 'Nothing interesting happens.', 'game');
      return true;
    }

    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'bury', 2);
    world.removeItem(player, 'muddy_skull', 1, { noted: false, slot });

    // Dismiss any temporary Restless Ghost NPC nearby with a farewell
    const nearby = world.getNearbyNpcs(obj.plane, obj.x, obj.z, 8);
    for (const n of nearby) {
      if (n.typeId === 'restless_ghost' && n.temporary) {
        world.queueOverhead(
          {
            entityKind: 1,
            entityId: n.id,
            color: 3,
            effect: 0,
            text: 'Thank you, mortal... farewell!',
          },
          n.plane,
          n.x,
          n.z
        );
        world.removeNpc(n.id);
      }
    }

    world.addChat(
      player,
      'You gently place the Muddy Skull inside the coffin. The Restless Ghost fades peacefully away.',
      'game'
    );
    completeQuest(world, player, 'restless_ghost');
    return true;
  }

  // Demon Slayer: Flush Varrock Palace Drain / Sewers Manhole / Varrock Fountain with Bucket of Water -> Sir Prysin's Key
  if (
    stack.itemId === 'bucket_of_water' &&
    getStage(player, 'demon_slayer') === 1 &&
    !ownsItemAnywhere(world, player, 'silverlight_key_prysin') &&
    (obj.name.toLowerCase().includes('varrock sewers') ||
      obj.name.toLowerCase().includes('varrock fountain'))
  ) {
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.removeItem(player, 'bucket_of_water', 1, { noted: false, slot });
    world.giveItem(player, 'bucket', 1, { dropIfFull: true });
    giveQuestItem(world, player, 'silverlight_key_prysin', 1);
    world.addChat(
      player,
      'You pour the water down the drain and wash Sir Prysin\'s Silverlight Key straight out of the grate!',
      'game'
    );
    return true;
  }

  // Demon Slayer: Use Silverlight on Dark Wizards' Stone Circle obelisk -> summon Delrith
  if (
    stack.itemId === 'silverlight' &&
    (obj.questTag === 'demon_slayer_circle' ||
      (obj.modelId === 'runecraft_obelisk' &&
        Math.abs(obj.x - VARROCK_ANCHORS.darkWizardsCircle.x) <= 12 &&
        Math.abs(obj.z - VARROCK_ANCHORS.darkWizardsCircle.z) <= 12)) &&
    (getStage(player, 'demon_slayer') === 2 ||
      getStage(player, 'demon_slayer') === 3)
  ) {
    if (getStage(player, 'demon_slayer') === 2) {
      setStage(world, player, 'demon_slayer', 3);
    }
    world.playPlayerAnim(player, 'attack_magic', 2);
    summonDelrithForPlayer(world, player);
    return true;
  }

  // Ernest the Chicken: Use Poisoned Fish Food (or Fish Food) on Draynor Manor Fountain -> Pressure Gauge
  if (
    obj.modelId === 'draynor_manor_fountain' &&
    (stack.itemId === 'poisoned_fish_food' || stack.itemId === 'fish_food')
  ) {
    const stage = getStage(player, 'ernest_the_chicken');
    if (stage < 2) {
      world.addChat(
        player,
        'Speak to Veronica and Professor Oddenstein before disturbing the fountain piranhas!',
        'game'
      );
      return true;
    }
    if (stack.itemId === 'fish_food') {
      world.addChat(
        player,
        'The piranhas gobble the unpoisoned fish food eagerly! Grab Poisoned Fish Food from Professor Oddenstein\'s lab bench!',
        'game'
      );
      return true;
    }
    if (ownsItemAnywhere(world, player, 'pressure_gauge')) {
      world.addChat(player, 'You already retrieved the Pressure Gauge from the fountain.', 'game');
      return true;
    }
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'open_interact', 2);
    world.removeItem(player, 'poisoned_fish_food', 1, { noted: false, slot });
    giveQuestItem(world, player, 'pressure_gauge', 1);
    world.addChat(
      player,
      'You toss the Poisoned Fish Food into the fountain — the piranhas float belly-up and you retrieve the Pressure Gauge!',
      'game'
    );
    return true;
  }

  if (handleBonusItemOnObject(world, player, slot, obj)) {
    return true;
  }
  return handleExpansionItemOnObject(world, player, slot, obj);
}

// ============================================================================
// QUEST ITEM-ON-ITEM INTERACTIONS (GOBLIN DIPLOMACY DYE MIXING)
// ============================================================================

export function handleQuestItemOnItem(
  world: WorldHost,
  player: ServerPlayer,
  fromSlot: number,
  toSlot: number
): boolean {
  if (
    player.activeTradeId ||
    !isValidSlot(fromSlot, INVENTORY_SIZE) ||
    !isValidSlot(toSlot, INVENTORY_SIZE) ||
    fromSlot === toSlot
  ) {
    return false;
  }
  const a = player.inventory[fromSlot];
  const b = player.inventory[toSlot];
  if (!a || !b || a.noted || b.noted) return false;

  const pairMatch = (id1: string, id2: string): boolean =>
    (a.itemId === id1 && b.itemId === id2) || (a.itemId === id2 && b.itemId === id1);

  // Red Dye + Yellow Dye -> Orange Dye
  if (pairMatch('red_dye', 'yellow_dye')) {
    world.removeItem(player, a.itemId, 1, { noted: false, slot: fromSlot });
    world.removeItem(player, b.itemId, 1, { noted: false, slot: toSlot });
    giveQuestItem(world, player, 'orange_dye', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the red and yellow dye to make Orange dye.', 'game');
    world.sendSfx(player, 'potion_mix', player.x, player.z);
    return true;
  }

  // Blue Dye + Yellow Dye -> Green Dye
  if (pairMatch('blue_dye', 'yellow_dye') && getItem('green_dye')) {
    world.removeItem(player, a.itemId, 1, { noted: false, slot: fromSlot });
    world.removeItem(player, b.itemId, 1, { noted: false, slot: toSlot });
    giveQuestItem(world, player, 'green_dye', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the blue and yellow dye to make Green dye.', 'game');
    world.sendSfx(player, 'potion_mix', player.x, player.z);
    return true;
  }

  // Red Dye + Blue Dye -> Purple Dye
  if (pairMatch('red_dye', 'blue_dye') && getItem('purple_dye')) {
    world.removeItem(player, a.itemId, 1, { noted: false, slot: fromSlot });
    world.removeItem(player, b.itemId, 1, { noted: false, slot: toSlot });
    giveQuestItem(world, player, 'purple_dye', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You mix the red and blue dye to make Purple dye.', 'game');
    world.sendSfx(player, 'potion_mix', player.x, player.z);
    return true;
  }

  // Orange Dye + Goblin Mail -> Orange Goblin Mail
  if (pairMatch('orange_dye', 'goblin_mail')) {
    world.removeItem(player, a.itemId, 1, { noted: false, slot: fromSlot });
    world.removeItem(player, b.itemId, 1, { noted: false, slot: toSlot });
    giveQuestItem(world, player, 'orange_goblin_mail', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You dye the goblin mail bright orange.', 'game');
    world.sendSfx(player, 'potion_mix', player.x, player.z);
    return true;
  }

  // Blue Dye + Goblin Mail -> Blue Goblin Mail
  if (pairMatch('blue_dye', 'goblin_mail')) {
    world.removeItem(player, a.itemId, 1, { noted: false, slot: fromSlot });
    world.removeItem(player, b.itemId, 1, { noted: false, slot: toSlot });
    giveQuestItem(world, player, 'blue_goblin_mail', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You dye the goblin mail bright blue.', 'game');
    world.sendSfx(player, 'potion_mix', player.x, player.z);
    return true;
  }

  // Dragon Slayer: Combine the 3 Crandor Map fragments into the complete Crandor Map
  const mapParts = new Set([
    'crandor_map_melzar',
    'crandor_map_thalzar',
    'crandor_map_lozar',
  ]);
  if (mapParts.has(a.itemId) && mapParts.has(b.itemId)) {
    const hasM = world.countItem(player, 'crandor_map_melzar', { includeNoted: false }) >= 1;
    const hasT = world.countItem(player, 'crandor_map_thalzar', { includeNoted: false }) >= 1;
    const hasL = world.countItem(player, 'crandor_map_lozar', { includeNoted: false }) >= 1;
    if (!hasM || !hasT || !hasL) {
      world.addChat(
        player,
        'You need all three Crandor Map fragments (Melzar\'s Maze, Ice Mountain Oracle, and Wormbrain) to assemble the map!',
        'game'
      );
      return true;
    }
    world.removeItem(player, 'crandor_map_melzar', 1, { noted: false });
    world.removeItem(player, 'crandor_map_thalzar', 1, { noted: false });
    world.removeItem(player, 'crandor_map_lozar', 1, { noted: false });
    giveQuestItem(world, player, 'crandor_map', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    if (getStage(player, 'dragon_slayer') === 2) {
      setStage(world, player, 'dragon_slayer', 3);
    }
    world.addChat(
      player,
      'You carefully piece together all three fragments into the complete Crandor Map! Take it to Captain Ned in Draynor Village.',
      'milestone'
    );
    return true;
  }

  if (handleWave6ItemOnItem(world, player, fromSlot, toSlot)) {
    return true;
  }
  if (handleBonusItemOnItem(world, player, fromSlot, toSlot)) {
    return true;
  }
  return handleExpansionItemOnItem(world, player, fromSlot, toSlot);
}

// ============================================================================
// QUEST BOSS & MONSTER KILL HOOKS (ALL 12 F2P QUESTS)
// ============================================================================

export function onQuestNpcKilled(
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
): void {
  // Always invoke F2P expansion, Wave 4 bonus & Wave 6 Slayer/Boss kill hooks!
  onExpansionNpcKilled(world, killer, npc);
  onBonusNpcKilled(world, killer, npc);
  onWave6NpcKilled(world, killer, npc);

  // 1. Vampyre Slayer — Count Draynor
  if (npc.typeId === 'count_draynor') {
    if (getStage(killer, 'vampyre_slayer') === 2) {
      const hasStake = world.countItem(killer, 'stake', { includeNoted: false }) >= 1;
      const hasHammer = world.countItem(killer, 'hammer', { includeNoted: false }) >= 1;
      if (hasStake && hasHammer) {
        world.removeItem(killer, 'stake', 1, { noted: false });
        world.addChat(
          killer,
          "You hammer the wooden stake straight through Count Draynor's heart!",
          'game'
        );
        completeQuest(world, killer, 'vampyre_slayer');
      } else {
        world.addChat(
          killer,
          'Without both a Stake and a Hammer, Count Draynor dissolves into mist and retreats to his coffin!',
          'alert'
        );
      }
    }
    return;
  }

  // 2. Demon Slayer — Delrith (wielding Silverlight)
  if (npc.typeId === 'delrith') {
    const dsStage = getStage(killer, 'demon_slayer');
    if (dsStage === 2 || dsStage === 3) {
      if (killer.equipment.weapon?.itemId === 'silverlight') {
        world.addChat(
          killer,
          'You raise Silverlight high and chant: "Carlem... Aber... Camerinthum... Purchai... Gabindo!" Delrith is banished back to the abyss!',
          'milestone'
        );
        completeQuest(world, killer, 'demon_slayer');
      } else {
        world.addChat(
          killer,
          'Delrith reforms! You must wield Silverlight to banish him!',
          'alert'
        );
      }
    }
    return;
  }

  // 3. Demon Slayer — Varrock Sewers grate fallback drop for Sir Prysin's Key
  if (
    getStage(killer, 'demon_slayer') === 1 &&
    npc.plane === 0 &&
    npc.x >= 924 &&
    npc.x <= 1020 &&
    npc.z >= 254 &&
    npc.z <= 352 &&
    !ownsItemAnywhere(world, killer, 'silverlight_key_prysin')
  ) {
    giveQuestItem(world, killer, 'silverlight_key_prysin', 1);
    world.addChat(
      killer,
      'You spot Sir Prysin\'s Silverlight Key glinting in the sewer grate and scoop it up!',
      'game'
    );
  }

  // 4. Dragon Slayer — Elvarg on Crandor Island
  if (npc.typeId === 'elvarg_dragon') {
    if (getStage(killer, 'dragon_slayer') === 4) {
      killer.tutorialFlags.dragon_slayer_elvarg_slain = true;
      killer.dirty = true;
      world.addChat(
        killer,
        "You have slain the mighty emerald dragon Elvarg! Return to Oziach west of Edgeville to claim your reward and unlock the Rune Platebody!",
        'milestone'
      );
      world.savePlayerDirty(killer, true);
    }
    return;
  }

  // 5. Dragon Slayer — Wormbrain kill drops Lozar's Crandor Map part
  if (
    npc.typeId === 'wormbrain' &&
    getStage(killer, 'dragon_slayer') === 2 &&
    !ownsItemAnywhere(world, killer, 'crandor_map_lozar') &&
    !ownsItemAnywhere(world, killer, 'crandor_map')
  ) {
    giveQuestItem(world, killer, 'crandor_map_lozar', 1);
    world.addChat(
      killer,
      'You recover Lozar\'s Crandor Map fragment from Wormbrain!',
      'game'
    );
  }

  // 6. Dragon Slayer — Melzar's Maze undead drop Melzar's Crandor Map part
  if (
    getStage(killer, 'dragon_slayer') === 2 &&
    npc.plane === 0 &&
    npc.x >= 158 &&
    npc.x <= 188 &&
    npc.z >= 810 &&
    npc.z <= 838 &&
    (npc.typeId === 'zombie' || npc.typeId === 'skeleton' || npc.typeId === 'giant_rat') &&
    !ownsItemAnywhere(world, killer, 'crandor_map_melzar') &&
    !ownsItemAnywhere(world, killer, 'crandor_map')
  ) {
    giveQuestItem(world, killer, 'crandor_map_melzar', 1);
    world.addChat(
      killer,
      "You claim Melzar's Crandor Map fragment from the fallen guardian of Melzar's Maze!",
      'game'
    );
  }

  // 7. Ernest the Chicken — Draynor Manor Skeleton (Rubber Tube) & Zombie (Oil Can)
  if (
    getStage(killer, 'ernest_the_chicken') === 2 &&
    npc.plane === 0 &&
    npc.x >= 360 &&
    npc.x <= 465 &&
    npc.z >= 655 &&
    npc.z <= 755
  ) {
    if (
      npc.typeId === 'skeleton' &&
      !ownsItemAnywhere(world, killer, 'rubber_tube')
    ) {
      giveQuestItem(world, killer, 'rubber_tube', 1);
      world.addChat(
        killer,
        'The Draynor Manor skeleton drops Professor Oddenstein\'s Rubber Tube!',
        'game'
      );
    } else if (
      npc.typeId === 'zombie' &&
      !ownsItemAnywhere(world, killer, 'oil_can')
    ) {
      giveQuestItem(world, killer, 'oil_can', 1);
      world.addChat(
        killer,
        'The Draynor Manor zombie drops Professor Oddenstein\'s Oil Can!',
        'game'
      );
    }
  }
}
