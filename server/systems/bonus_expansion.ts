// Wave 4 Iconic Member-Origin Bonus Gameplay Systems (100% FREE FOR ALL PLAYERS!)
// Strictly additive module exporting clean 5-line integration hooks for @server-gameplay:
//  1. Authentic Weapon Special Attacks (DDS Puncture + Poison, D-Scimitar Sever 5s Prayer Disable,
//     D-Longsword Cleave +25%, D-Battleaxe Rampage "Raarrrrrgggggghh!" +15% Str, Abyssal Whip Energy Drain,
//     Granite Maul Quick Smash instant hit, Magic Shortbow Snapshot double arrow — ZERO fake F2P specs!)
//  2. Iconic Boss Mechanics: King Black Dragon 4-head Dragonfire multi-breath (Fire/Poison/Shock/Freeze),
//     Giant Mole <50% HP burrowing + Falador Park Spade mole-hill entry, Barrows Crypt 6 Brothers +
//     Reward Chest (24 Barrows pieces!), Warriors' Guild sequential Bronze -> Dragon Defender drops!
//  3. Three Complete Playable Bonus Quests (+8 QP -> 25 Quests / 52 QP!):
//     - Druidic Ritual (4 QP, Kaqemeex & Sanfew, Cauldron of Thunder 4 enchanted meats, Taverley Herblore!)
//     - Lost City (3 QP, Shamus -> Tree Spirit -> Dramen Branch/Staff -> Zanaris Shed -> Dragon Market!)
//     - Warriors' Guild Defenders (1 QP, Kamfreena & Cyclops Arena -> Bronze..Dragon Defenders!)
//  4. Saradomin Brew & Super Restore drinking, Dragonfire Shield forging, Herblore potion brewing,
//     Barrows gear combat passives (Dharok/Verac/Guthan), and Poison DoT ticking.

import {
  CollisionFlag,
  FULL_WALK_BLOCK,
  HitsplatKind,
  INVENTORY_SIZE,
  MAX_RUN_ENERGY,
  ProjectileKind,
  type Plane,
  type WorldObjectDef,
} from '../../shared/types.js';
import { playPlayerBlockAnim } from './animHelpers.js';
import {
  BARROWS_BROTHERS,
  BARROWS_REWARD_ITEMS,
  BONUS_AUTHENTIC_SPEC_WEAPONS,
  DEFENDER_LADDER,
  type BarrowsBrotherId,
} from '../../shared/bonus_expansion.js';
import {
  ITEMS_BY_ID,
  getItem,
  type ItemDef,
  type SpecialAttackDef,
} from '../../shared/items.js';
import {
  QUESTS_BY_ID,
  getTotalQuestPoints,
  type QuestId,
} from '../../shared/quests.js';
import { SKILL_META, type SkillId } from '../../shared/skills.js';
import { getTileIndex } from '../../shared/worldMap.js';
import { DUNGEON_PORTALS } from '../../shared/regions/dungeons.js';
import { isFaladorMoleHill } from '../../shared/regions/falador.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { disableOverheadPrayers } from './prayer.js';
import { openShop } from './shops.js';
import { isValidSlot } from './security.js';

// ============================================================================
// PORTAL LOOKUP HELPER (Auto-binds dynamically as dungeons.ts exports new realms)
// ============================================================================
type PortalDict = Record<
  string,
  Record<string, { plane: Plane; x: number; z: number }> | undefined
>;

function getDungeonPortal(
  realm: string,
  key = 'entry'
): { plane: Plane; x: number; z: number } | null {
  const dict = DUNGEON_PORTALS as unknown as PortalDict;
  const target = dict[realm]?.[key];
  return target ? { plane: target.plane, x: target.x, z: target.z } : null;
}

// ============================================================================
// INTERNAL QUEST & INVENTORY HELPERS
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

function ownsAnywhere(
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

function completeBonusQuest(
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

  const rewardLines: string[] = [];
  rewardLines.push(
    `${def.rewards.questPoints} Quest Point${def.rewards.questPoints === 1 ? '' : 's'}`
  );
  if (def.rewards.xp) {
    for (const [skillKey, xpVal] of Object.entries(def.rewards.xp)) {
      if (!xpVal) continue;
      const skill = skillKey as SkillId;
      world.grantXp(player, skill, xpVal);
      rewardLines.push(`${xpVal.toLocaleString()} ${SKILL_META[skill].name} XP`);
    }
  }
  if (def.rewards.items) {
    for (const r of def.rewards.items) {
      giveItemSafe(world, player, r.itemId, r.qty);
      const itemName = getItem(r.itemId)?.name ?? r.itemId;
      rewardLines.push(`${r.qty > 1 ? `${r.qty.toLocaleString()}x ` : ''}${itemName}`);
    }
  }
  if (def.rewards.unlockText) {
    rewardLines.push(def.rewards.unlockText);
  }

  world.sendSkills(player);
  world.sendQuests(player);
  world.sendSfx(player, 'quest_complete', player.x, player.z);
  world.addChat(
    player,
    `Congratulations! You have completed ${def.name}! (${rewardLines.join(', ')})`,
    'milestone'
  );
  world.sendJson(player, {
    t: 'quest_complete',
    questId,
    title: def.name,
    questPointsAwarded: def.rewards.questPoints,
    rewardLines,
  });
  world.savePlayerDirty(player, true);
}

function npcStep(
  npc: ServerNpc,
  lines: string[],
  opts?: Partial<ActiveDialogueStep>
): ActiveDialogueStep {
  return {
    npcId: npc.id,
    npcName: npc.archetype.name,
    npcModelId: npc.archetype.modelId,
    lines,
    ...opts,
  };
}

function playerStep(
  player: ServerPlayer,
  lines: string[],
  opts?: Partial<ActiveDialogueStep>
): ActiveDialogueStep {
  return {
    npcName: player.displayName,
    lines,
    ...opts,
  };
}

// ============================================================================
// 1. AUTHENTIC POISON ENGINE (DDS Puncture + KBD Poison Breath!)
// ============================================================================
interface PoisonEntry {
  damage: number;
  nextTick: number;
  sourcePlayerId: number | null;
}

const playerPoison = new Map<number, PoisonEntry>();
const npcPoison = new Map<number, PoisonEntry>();

export function applyPoisonToPlayer(
  world: WorldHost,
  target: ServerPlayer,
  startDamage = 6,
  sourcePlayerId: number | null = null
): void {
  const existing = playerPoison.get(target.id);
  if (existing && existing.damage >= startDamage) return;
  playerPoison.set(target.id, {
    damage: Math.max(1, Math.min(12, Math.floor(startDamage))),
    nextTick: world.tick + 12,
    sourcePlayerId,
  });
  world.addChat(target, 'You have been poisoned!', 'alert');
}

export function applyPoisonToNpc(
  world: WorldHost,
  npc: ServerNpc,
  startDamage = 6,
  sourcePlayerId: number | null = null
): void {
  if (npc.dead || npc.archetype.undead) return;
  const existing = npcPoison.get(npc.id);
  if (existing && existing.damage >= startDamage) return;
  npcPoison.set(npc.id, {
    damage: Math.max(1, Math.min(12, Math.floor(startDamage))),
    nextTick: world.tick + 10,
    sourcePlayerId,
  });
}

export function clearPlayerPoison(playerId: number): void {
  playerPoison.delete(playerId);
  pendingWineFermentations.delete(playerId);
}

const pendingWineFermentations = new Map<number, number>();
export const WINE_FERMENT_TICKS = 12;

export function schedulePlayerWineFermentation(world: WorldHost, playerId: number): void {
  pendingWineFermentations.set(playerId, world.tick + WINE_FERMENT_TICKS);
}

function rollWineFermentSuccess(player: ServerPlayer): boolean {
  const cookLvl = player.skills.cooking.boostedLevel;
  if (cookLvl >= 68) return true;
  const successChance = Math.max(0.5, Math.min(1, 0.5 + (cookLvl - 35) * 0.015));
  return Math.random() < successChance;
}

/**
 * Ferments a single `unfermented_wine` inventory slot immediately when a player clicks Eat/Drink on it.
 */
export function fermentSingleWineSlot(
  world: WorldHost,
  player: ServerPlayer,
  invSlot: number
): boolean {
  if (player.dead || player.activeTradeId || !isValidSlot(invSlot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[invSlot];
  if (!stack || stack.noted || stack.itemId !== 'unfermented_wine') return false;

  const success = rollWineFermentSuccess(player);
  const outId = success
    ? 'jug_of_wine'
    : ITEMS_BY_ID.jug_of_bad_wine
      ? 'jug_of_bad_wine'
      : 'jug_of_wine';
  player.inventory[invSlot] = { itemId: outId, qty: 1 };
  if (outId === 'jug_of_wine') {
    world.grantXp(player, 'cooking', 200);
    world.sendSkills(player);
    world.addChat(player, 'Your unfermented wine finishes fermenting into a fine Jug of wine! (+200 Cooking XP)');
  } else {
    world.addChat(player, 'Oh dear, your wine turned sour into a Jug of bad wine.');
  }
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSfx(player, 'water_fill', player.x, player.z);
  player.dirty = true;
  if (!player.inventory.some((s) => s && !s.noted && s.itemId === 'unfermented_wine')) {
    pendingWineFermentations.delete(player.id);
  }
  return true;
}

/**
 * Batch-ferments all `unfermented_wine` jugs in a player's inventory once the 12-tick timer elapses.
 */
export function fermentAllPlayerWines(world: WorldHost, player: ServerPlayer): number {
  let good = 0;
  let bad = 0;
  for (let i = 0; i < player.inventory.length; i++) {
    const s = player.inventory[i];
    if (!s || s.noted || s.itemId !== 'unfermented_wine') continue;
    const ok = rollWineFermentSuccess(player);
    const outId = ok
      ? 'jug_of_wine'
      : ITEMS_BY_ID.jug_of_bad_wine
        ? 'jug_of_bad_wine'
        : 'jug_of_wine';
    player.inventory[i] = { itemId: outId, qty: 1 };
    if (outId === 'jug_of_wine') good++;
    else bad++;
  }
  const total = good + bad;
  if (total > 0) {
    if (good > 0) {
      world.grantXp(player, 'cooking', good * 200);
      world.sendSkills(player);
    }
    world.recalcWeight(player);
    world.sendInventory(player);
    world.sendSfx(player, 'water_fill', player.x, player.z);
    if (good > 0 && bad > 0) {
      world.addChat(
        player,
        `Your wine finishes fermenting: ${good} Jug(s) of wine (+${good * 200} Cooking XP) and ${bad} Jug(s) of bad wine.`
      );
    } else if (good > 0) {
      world.addChat(
        player,
        `Your wine finishes fermenting into ${good} fine Jug${good === 1 ? '' : 's'} of wine! (+${good * 200} Cooking XP)`
      );
    } else {
      world.addChat(
        player,
        `Oh dear, ${bad} jug${bad === 1 ? '' : 's'} of wine went sour into Jug of bad wine.`
      );
    }
    player.dirty = true;
  }
  return total;
}

/** Cleans per-NPC poison & Giant Mole burrow cooldown state on NPC death/despawn (0 leaks!). */
export function clearNpcBonusState(npcId: number): void {
  npcPoison.delete(npcId);
  moleBurrowCooldown.delete(npcId);
}

/**
 * Call once per server tick from tickWorldSystems(world) to advance DDS & KBD poison splats.
 */
export function tickBonusPoison(world: WorldHost): void {
  for (const [playerId, entry] of playerPoison) {
    const p = world.getPlayerById(playerId);
    if (!p || p.dead) {
      playerPoison.delete(playerId);
      continue;
    }
    if (world.tick < entry.nextTick) continue;
    const dmg = Math.min(p.currentHp, entry.damage);
    p.currentHp = Math.max(0, p.currentHp - dmg);
    p.skills.hitpoints.boostedLevel = p.currentHp;
    p.dirty = true;
    world.queueHitsplat(
      { targetKind: 0, targetId: p.id, damage: dmg, hitType: HitsplatKind.POISON },
      p.plane,
      p.x,
      p.z
    );
    world.sendSkills(p);
    if (p.currentHp <= 0) {
      playerPoison.delete(playerId);
      world.handlePlayerDeath(p, entry.sourcePlayerId);
      continue;
    }
    entry.damage -= 1;
    if (entry.damage <= 0) {
      playerPoison.delete(playerId);
    } else {
      entry.nextTick = world.tick + 12;
    }
  }

  for (const [npcId, entry] of npcPoison) {
    const npc = world.getNpcById(npcId);
    if (!npc || npc.dead) {
      npcPoison.delete(npcId);
      continue;
    }
    if (world.tick < entry.nextTick) continue;
    const dmg = Math.min(npc.hp, entry.damage);
    npc.hp = Math.max(0, npc.hp - dmg);
    if (entry.sourcePlayerId !== null && dmg > 0) {
      npc.damageContributors.set(
        entry.sourcePlayerId,
        (npc.damageContributors.get(entry.sourcePlayerId) ?? 0) + dmg
      );
    }
    world.queueHitsplat(
      { targetKind: 1, targetId: npc.id, damage: dmg, hitType: HitsplatKind.POISON },
      npc.plane,
      npc.x,
      npc.z
    );
    if (npc.hp <= 0) {
      npc.dead = true;
      npc.respawnAtTick = world.tick + npc.archetype.respawnTicks;
      npc.combatTargetPlayerId = null;
      world.playNpcAnim(npc, 'death', 3);
      npcPoison.delete(npcId);
      const killer =
        entry.sourcePlayerId !== null
          ? world.getPlayerById(entry.sourcePlayerId)
          : undefined;
      if (killer) {
        world.notifyQuestKill(killer, npc);
      }
      continue;
    }
    entry.damage -= 1;
    if (entry.damage <= 0) {
      npcPoison.delete(npcId);
    } else {
      entry.nextTick = world.tick + 10;
    }
  }

  for (const [playerId, readyTick] of pendingWineFermentations) {
    const p = world.getPlayerById(playerId);
    if (!p || p.dead) {
      pendingWineFermentations.delete(playerId);
      continue;
    }
    if (world.tick < readyTick) continue;
    pendingWineFermentations.delete(playerId);
    fermentAllPlayerWines(world, p);
  }
}

// ============================================================================
// 2. AUTHENTIC WEAPON SPECIAL ATTACKS & BARROWS COMBAT PASSIVES
// ============================================================================
export function isBonusAuthenticSpecWeapon(weaponId: string | undefined): boolean {
  return Boolean(weaponId && BONUS_AUTHENTIC_SPEC_WEAPONS.has(weaponId));
}

export function getBonusSpecialAttack(
  weapon: ItemDef | undefined
): SpecialAttackDef | undefined {
  if (!weapon?.specialAttack) return undefined;
  if (!BONUS_AUTHENTIC_SPEC_WEAPONS.has(weapon.id)) return undefined;
  return weapon.specialAttack;
}

export function getBonusSpecSfx(specId: SpecialAttackDef['id'] | undefined): string {
  switch (specId) {
    case 'puncture':
      return 'spec_dds';
    case 'sever':
      return 'spec_dscim';
    case 'cleave':
      return 'spec_dlong';
    case 'rampage':
      return 'spec_dbaxe';
    case 'energy_drain':
      return 'spec_whip';
    case 'quick_smash':
      return 'spec_gmaul';
    case 'snapshot':
      return 'spec_msb';
    default:
      return 'special_attack';
  }
}

/**
 * Call inside `toggle_special` BEFORE arming `player.specArmed`:
 * Handles instant-cast special attacks:
 *  - Dragon Battleaxe `Rampage` (100% energy, "Raarrrrrgggggghh!", +15% + 10 Strength boost!)
 *  - Granite Maul `Quick Smash` (50% energy, instant extra melee smash while engaged in combat!)
 * Returns true if the special was immediately executed so caller skips toggling `specArmed`.
 */
export function tryHandleInstantSpecialToggle(
  world: WorldHost,
  player: ServerPlayer,
  weapon: ItemDef | undefined
): boolean {
  const spec = getBonusSpecialAttack(weapon);
  if (!spec || !weapon) return false;

  // 1. Dragon Battleaxe — Rampage (100% spec, instant self-buff + iconic warcry!)
  if (spec.id === 'rampage') {
    if (player.specialEnergy < spec.energyCost) {
      player.specArmed = false;
      world.addChat(player, 'You do not have enough special attack energy (needs 100%).');
      return true;
    }
    player.specialEnergy -= spec.energyCost;
    player.specArmed = false;

    const drainSkills: SkillId[] = ['attack', 'defence', 'ranged', 'magic'];
    let totalDrained = 0;
    for (const sk of drainSkills) {
      const s = player.skills[sk];
      const drain = Math.max(1, Math.floor(s.boostedLevel * 0.1));
      s.boostedLevel = Math.max(1, s.boostedLevel - drain);
      totalDrained += drain;
    }
    const str = player.skills.strength;
    const pctBoost = Math.floor(str.level * (spec.boostStrPct ?? 0.15));
    const rampageBoost = Math.max(pctBoost + 10, 10 + Math.floor(totalDrained * 0.25));
    const targetStr = str.level + rampageBoost;
    if (targetStr > str.boostedLevel) {
      str.boostedLevel = targetStr;
    }

    world.playPlayerAnim(player, 'spec_attack', 3);
    world.broadcastSfx(player.plane, player.x, player.z, 'spec_dbaxe', 16);
    world.queueOverhead(
      {
        entityKind: 0,
        entityId: player.id,
        color: 0,
        effect: 0,
        text: 'Raarrrrrgggggghh!',
      },
      player.plane,
      player.x,
      player.z
    );
    world.addChat(
      player,
      `You unleash Rampage! Your Strength surges to ${str.boostedLevel}/${str.level}!`,
      'milestone'
    );
    world.sendSkills(player);
    world.sendJson(player, {
      t: 'state_sync',
      state: { specialEnergy: player.specialEnergy, specArmed: false },
    });
    player.dirty = true;
    return true;
  }

  // 2. Granite Maul — Quick Smash (50% spec: instant bonus crush hit when already in melee range!)
  if (spec.id === 'quick_smash' && !player.specArmed) {
    if (player.specialEnergy < spec.energyCost) {
      world.addChat(player, 'You do not have enough special attack energy (needs 50%).');
      return true;
    }
    // Check if player is currently fighting an adjacent NPC for an immediate instant smash!
    if (player.combatTargetKind === 'npc' && player.combatTargetId !== null) {
      const npc = world.getNpcById(player.combatTargetId);
      if (
        npc &&
        !npc.dead &&
        npc.plane === player.plane &&
        Math.max(Math.abs(player.x - npc.x), Math.abs(player.z - npc.z)) <=
          npc.archetype.size + 1
      ) {
        player.specialEnergy -= spec.energyCost;
        player.specArmed = false;
        const maxHit = Math.max(
          8,
          Math.floor(
            0.5 +
              ((player.skills.strength.boostedLevel + 11) * (79 + 64)) / 640
          )
        );
        const dmg =
          Math.random() < 0.72
            ? Math.min(npc.hp, Math.floor(Math.random() * (maxHit + 1)))
            : 0;
        npc.hp = Math.max(0, npc.hp - dmg);
        if (dmg > 0) {
          npc.damageContributors.set(
            player.id,
            (npc.damageContributors.get(player.id) ?? 0) + dmg
          );
          world.grantXp(player, 'strength', dmg * 4);
          world.grantXp(player, 'hitpoints', Math.round(dmg * 1.33));
        }
        world.faceTile(player, npc.x, npc.z);
        world.playPlayerAnim(player, 'spec_attack', 3);
        world.broadcastSfx(player.plane, player.x, player.z, 'spec_gmaul', 16);
        world.queueHitsplat(
          {
            targetKind: 1,
            targetId: npc.id,
            damage: dmg,
            hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
          },
          npc.plane,
          npc.x,
          npc.z
        );
        world.addChat(player, 'You unleash an instant Quick Smash!');
        if (npc.hp <= 0) {
          npc.dead = true;
          npc.respawnAtTick = world.tick + npc.archetype.respawnTicks;
          npc.combatTargetPlayerId = null;
          world.playNpcAnim(npc, 'death', 3);
          world.notifyQuestKill(player, npc);
        }
        world.sendJson(player, {
          t: 'state_sync',
          state: { specialEnergy: player.specialEnergy, specArmed: false },
        });
        player.dirty = true;
        return true;
      }
    }
    // Otherwise fall through so standard toggle_special arms `specArmed = true` for the next 2-hit swing!
    return false;
  }

  return false;
}

/**
 * Call after a melee/ranged special attack resolves against an NPC or Player:
 *  - Dragon Dagger(p++) `Puncture`: inflicts Poison (6 -> 1) on hit!
 *  - Dragon Scimitar `Sever`: disables target player's Overhead Protection Prayers for 5s (9 ticks)!
 *  - Abyssal Whip `Energy Drain`: steals 10% (1,000) run energy from target player!
 *  - Guthan's Warspear passive: 25% chance to heal attacker for damage dealt!
 */
export function applyBonusSpecialAndSetPostHit(
  world: WorldHost,
  attacker: ServerPlayer,
  targetKind: 'npc' | 'player',
  target: ServerNpc | ServerPlayer,
  weapon: ItemDef | undefined,
  usedSpec: SpecialAttackDef | undefined,
  totalDamage: number
): void {
  if (usedSpec && weapon) {
    // DDS Poison on Puncture (also allow normal dragon_dagger_p attacks to proc poison at 25%)
    if (usedSpec.id === 'puncture' && weapon.id === 'dragon_dagger_p' && totalDamage > 0) {
      if (targetKind === 'npc') {
        applyPoisonToNpc(world, target as ServerNpc, 6, attacker.id);
      } else {
        applyPoisonToPlayer(world, target as ServerPlayer, 6, attacker.id);
      }
    }
    // Dragon Scimitar Sever: disable overhead prayers for 5s (9 ticks) in PvP
    if (usedSpec.id === 'sever' && targetKind === 'player' && totalDamage > 0) {
      disableOverheadPrayers(world, target as ServerPlayer, 9);
      world.addChat(
        attacker,
        `Your Sever slices through ${(target as ServerPlayer).displayName}'s protection prayers for 5 seconds!`
      );
    }
    // Abyssal Whip Energy Drain: steal 10% run energy from target player
    if (usedSpec.id === 'energy_drain') {
      if (targetKind === 'player') {
        const victim = target as ServerPlayer;
        const drainAmt = Math.min(
          victim.runEnergy,
          Math.floor(MAX_RUN_ENERGY * (usedSpec.drainRunPct ?? 0.1))
        );
        if (drainAmt > 0) {
          victim.runEnergy = Math.max(0, victim.runEnergy - drainAmt);
          attacker.runEnergy = Math.min(MAX_RUN_ENERGY, attacker.runEnergy + drainAmt);
          world.addChat(victim, 'Your run energy has been drained by an Abyssal whip!', 'alert');
          world.addChat(attacker, "Your Abyssal whip drains your foe's run energy!");
        }
      } else if (totalDamage > 0) {
        attacker.runEnergy = Math.min(MAX_RUN_ENERGY, attacker.runEnergy + 500);
      }
    }
  } else if (weapon?.id === 'dragon_dagger_p' && totalDamage > 0 && Math.random() < 0.25) {
    if (targetKind === 'npc') {
      applyPoisonToNpc(world, target as ServerNpc, 6, attacker.id);
    } else {
      applyPoisonToPlayer(world, target as ServerPlayer, 6, attacker.id);
    }
  }

  // Guthan's Warspear / Set life-leech passive (25% chance to heal for damage dealt!)
  if (weapon?.id === 'guthans_warspear' && totalDamage > 0 && Math.random() < 0.25) {
    const maxHp = attacker.skills.hitpoints.level;
    const heal = Math.min(maxHp - attacker.currentHp, totalDamage);
    if (heal > 0) {
      attacker.currentHp += heal;
      attacker.skills.hitpoints.boostedLevel = attacker.currentHp;
      world.queueHitsplat(
        { targetKind: 0, targetId: attacker.id, damage: heal, hitType: HitsplatKind.HEAL },
        attacker.plane,
        attacker.x,
        attacker.z
      );
      world.sendSkills(attacker);
      attacker.dirty = true;
    }
  }
}

/**
 * Authentic Dharok's Greataxe low-HP berserker multiplier (up to ~1.99x with full Dharok's at 1 HP!).
 */
export function getBonusMaxHitMultiplier(
  player: ServerPlayer,
  weapon: ItemDef | undefined
): number {
  if (weapon?.id === 'dharoks_greataxe') {
    const maxHp = Math.max(10, player.skills.hitpoints.level);
    const missingHp = Math.max(0, maxHp - player.currentHp);
    const fullSet =
      player.equipment.head?.itemId === 'dharoks_helm' &&
      player.equipment.body?.itemId === 'dharoks_platebody' &&
      player.equipment.legs?.itemId === 'dharoks_platelegs';
    if (fullSet) {
      return 1 + (missingHp / 100) * (maxHp / 100);
    }
    return 1 + (missingHp / maxHp) * 0.2;
  }
  return 1.0;
}

/**
 * Verac's Flail (25% chance) & Diamond Bolts (e) (10% chance) pierce protection/defence!
 */
export function shouldBonusAttackBypassProtection(
  player: ServerPlayer,
  weapon: ItemDef | undefined
): boolean {
  if (weapon?.id === 'veracs_flail' && Math.random() < 0.25) return true;
  if (
    weapon?.id === 'rune_crossbow' &&
    player.equipment.ammo?.itemId === 'diamond_bolts_e' &&
    Math.random() < 0.1
  ) {
    return true;
  }
  return false;
}

// ============================================================================
// 3. SARADOMIN BREW & SUPER RESTORE DRINKING
// ============================================================================
export function handleBonusPotionDrink(
  world: WorldHost,
  player: ServerPlayer,
  invSlot: number
): boolean {
  if (player.dead || world.tick < player.stunUntilTick) return false;
  if (player.activeTradeId || !isValidSlot(invSlot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[invSlot];
  if (!stack || stack.noted) return false;
  const def = ITEMS_BY_ID[stack.itemId];
  if (!def || !def.potionEffect) return false;

  const isBrew = def.id.startsWith('saradomin_brew_');
  const isRestore = def.id.startsWith('super_restore_');
  if (!isBrew && !isRestore) return false;

  if (player.potionDelay > 0) return true;
  player.inventory[invSlot] = { itemId: def.potionEffect.nextItemId, qty: 1 };
  player.potionDelay = 3;

  if (isBrew) {
    const baseHp = player.skills.hitpoints.level;
    const healAmt = Math.floor(baseHp * 0.15) + 2;
    const overhealCap = baseHp + healAmt;
    player.currentHp = Math.min(overhealCap, player.currentHp + healAmt);
    player.skills.hitpoints.boostedLevel = player.currentHp;

    const defSkill = player.skills.defence;
    const targetDef = defSkill.level + Math.floor(defSkill.level * 0.2) + 2;
    if (targetDef > defSkill.boostedLevel) defSkill.boostedLevel = targetDef;

    for (const sk of ['attack', 'strength', 'ranged', 'magic'] as SkillId[]) {
      const st = player.skills[sk];
      st.boostedLevel = Math.max(1, st.boostedLevel - Math.floor(st.boostedLevel * 0.1) - 2);
    }
    world.addChat(player, 'You drink some of the foul liquid. Your Hitpoints and Defence surge!');
  } else {
    const basePray = player.skills.prayer.level;
    const restorePray = Math.floor(basePray * 0.25) + 8;
    player.currentPrayer = Math.min(basePray, player.currentPrayer + restorePray);
    player.skills.prayer.boostedLevel = player.currentPrayer;

    for (const sk of ['attack', 'strength', 'defence', 'ranged', 'magic'] as SkillId[]) {
      const st = player.skills[sk];
      if (st.boostedLevel < st.level) {
        st.boostedLevel = Math.min(st.level, st.boostedLevel + Math.floor(st.level * 0.25) + 8);
      }
    }
    world.sendPrayers(player);
    world.addChat(player, 'You drink some of your super restore potion.');
  }

  world.playPlayerAnim(player, 'drink_potion', 2);
  world.sendSfx(player, 'drink');
  world.sendSkills(player);
  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
  return true;
}

// ============================================================================
// 4. BOSS MECHANICS: KBD MULTI-BREATH, GIANT MOLE BURROW, DEFENDERS & BARROWS
// ============================================================================
export function hasDragonfireShieldProtection(player: ServerPlayer): boolean {
  const shieldId = player.equipment.shield?.itemId;
  return shieldId === 'anti_dragon_shield' || shieldId === 'dragonfire_shield';
}

/**
 * Call from `npcAI.ts` when an NPC executes its attack on a player.
 * Handles:
 *  - King Black Dragon 4-Head Dragonfire Multi-Breath (Fire, Poison, Shock, Freeze!)
 *  - Blue Dragon Dragonfire Breath (reduced by Anti-dragon shield / Dragonfire shield / Antifire!)
 *  - Dharok low-HP berserker strike, Verac prayer-pierce, Guthan life-leech!
 * Returns `true` if the boss attack was executed here (caller skips default melee/magic roll).
 */
export function tryExecuteBonusBossAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer,
  hasAntifire: boolean
): boolean {
  const typeId = npc.archetype.typeId;

  // 1. King Black Dragon — Authentic 4-Breath Attack (Fire / Poison / Shock / Freeze)
  if (typeId === 'king_black_dragon') {
    const dist = Math.max(Math.abs(target.x - npc.x), Math.abs(target.z - npc.z));
    // Adjacent: 45% normal melee bite (let npcAI run standard melee), 55% dragonfire breath; distant: 100% breath!
    if (dist <= npc.archetype.size && Math.random() < 0.45) {
      return false;
    }

    const shieldId = target.equipment.shield?.itemId;
    const hasDfs = shieldId === 'dragonfire_shield';
    const hasShield = hasDfs || shieldId === 'anti_dragon_shield';
    const hasMagePray = target.activePrayers.includes('protect_from_magic');

    const roll = Math.random();
    const breathKind: 'fire' | 'poison' | 'shock' | 'freeze' =
      roll < 0.4
        ? 'fire'
        : roll < 0.62
          ? 'poison'
          : roll < 0.82
            ? 'shock'
            : 'freeze';

    let maxHit: number;
    if (breathKind === 'fire') {
      if (hasDfs && hasAntifire) maxHit = 0;
      else if (hasShield && hasAntifire) maxHit = 5;
      else if (hasShield) maxHit = 15;
      else if (hasAntifire) maxHit = 25;
      else maxHit = 65;
    } else {
      // KBD special breaths (Poison / Shock / Freeze) bypass pure Antifire partially — Shield/DFS + Protect Magic reduce heavily!
      if (hasShield && hasMagePray) maxHit = 10;
      else if (hasShield) maxHit = 15;
      else if (hasMagePray) maxHit = 25;
      else maxHit = 50;
    }

    const dmg = Math.min(target.currentHp, Math.floor(Math.random() * (maxHit + 1)));
    const projKind =
      breathKind === 'fire'
        ? ProjectileKind.DRAGONFIRE
        : breathKind === 'poison'
          ? ProjectileKind.EARTH_BLAST
          : breathKind === 'shock'
            ? ProjectileKind.WIND_BLAST
            : ProjectileKind.WATER_BLAST;

    world.faceTile(npc, target.x, target.z);
    world.playNpcAnim(npc, 'attack_magic', 2);
    world.broadcastSfx(npc.plane, npc.x, npc.z, 'kbd_breath', 18);
    world.queueProjectile({
      srcX: npc.x,
      srcZ: npc.z,
      dstX: target.x,
      dstZ: target.z,
      plane: npc.plane,
      kind: projKind,
      ticks: 1,
    });

    if (hasShield) {
      world.addChat(
        target,
        `Your ${hasDfs ? 'Dragonfire shield' : 'Anti-dragon shield'} absorbs most of the King Black Dragon's ${breathKind} breath!`
      );
    } else {
      world.addChat(
        target,
        `You are scorched by the King Black Dragon's ${breathKind} breath! (Equip an Anti-dragon or Dragonfire shield!)`,
        'alert'
      );
    }

    target.currentHp = Math.max(0, target.currentHp - dmg);
    target.skills.hitpoints.boostedLevel = target.currentHp;
    target.dirty = true;
    world.queueHitsplat(
      {
        targetKind: 0,
        targetId: target.id,
        damage: dmg,
        hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
      },
      target.plane,
      target.x,
      target.z
    );

    // Secondary special-breath effects!
    if (breathKind === 'poison' && (!hasShield || Math.random() < 0.35)) {
      applyPoisonToPlayer(world, target, 8, null);
    } else if (breathKind === 'shock') {
      for (const sk of ['attack', 'strength', 'defence', 'ranged', 'magic'] as SkillId[]) {
        target.skills[sk].boostedLevel = Math.max(1, target.skills[sk].boostedLevel - 2);
      }
      world.addChat(target, 'You feel shocked and slightly weakened!', 'alert');
    } else if (breathKind === 'freeze') {
      target.bindUntilTick = Math.max(target.bindUntilTick, world.tick + 4);
      world.addChat(target, 'You have been frozen solid for a moment!', 'alert');
    }

    world.sendSkills(target);
    if (target.currentHp <= 0) {
      world.handlePlayerDeath(target, null);
    } else {
      playPlayerBlockAnim(world, target, 2);
    }
    return true;
  }

  // 2. Blue Dragon — 35% Dragonfire Breath
  if (typeId === 'blue_dragon' && Math.random() < 0.35) {
    const hasShield = hasDragonfireShieldProtection(target);
    const maxFire =
      hasShield && hasAntifire ? 1 : hasShield ? 5 : hasAntifire ? 15 : 45;
    const dmg = Math.min(target.currentHp, Math.floor(Math.random() * (maxFire + 1)));
    world.faceTile(npc, target.x, target.z);
    world.playNpcAnim(npc, 'attack_magic', 2);
    world.queueProjectile({
      srcX: npc.x,
      srcZ: npc.z,
      dstX: target.x,
      dstZ: target.z,
      plane: npc.plane,
      kind: ProjectileKind.DRAGONFIRE,
      ticks: 1,
    });
    target.currentHp = Math.max(0, target.currentHp - dmg);
    target.skills.hitpoints.boostedLevel = target.currentHp;
    target.dirty = true;
    world.queueHitsplat(
      {
        targetKind: 0,
        targetId: target.id,
        damage: dmg,
        hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
      },
      target.plane,
      target.x,
      target.z
    );
    world.sendSkills(target);
    if (target.currentHp <= 0) {
      world.handlePlayerDeath(target, null);
    } else {
      playPlayerBlockAnim(world, target, 2);
    }
    return true;
  }

  // 3. Dharok the Wretched — Berserker low-HP smash!
  if (typeId === 'dharok') {
    const missingRatio = (npc.maxHp - npc.hp) / Math.max(1, npc.maxHp);
    if (missingRatio > 0.25 && !target.activePrayers.includes('protect_from_melee')) {
      const boostedMax = Math.floor(npc.archetype.maxHit * (1 + missingRatio * 0.95));
      const hit = Math.random() < 0.55;
      const dmg = hit ? Math.min(target.currentHp, Math.floor(Math.random() * (boostedMax + 1))) : 0;
      world.faceTile(npc, target.x, target.z);
      world.playNpcAnim(npc, 'attack_slash', 2);
      target.currentHp = Math.max(0, target.currentHp - dmg);
      target.skills.hitpoints.boostedLevel = target.currentHp;
      target.dirty = true;
      world.queueHitsplat(
        {
          targetKind: 0,
          targetId: target.id,
          damage: dmg,
          hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
        },
        target.plane,
        target.x,
        target.z
      );
      world.sendSkills(target);
      if (target.currentHp <= 0) {
        world.handlePlayerDeath(target, null);
      } else {
        playPlayerBlockAnim(world, target, 2);
      }
      return true;
    }
  }

  // 4. Verac the Defiled — 25% chance to pierce Protect from Melee!
  if (typeId === 'verac' && target.activePrayers.includes('protect_from_melee') && Math.random() < 0.25) {
    const dmg = Math.min(target.currentHp, 1 + Math.floor(Math.random() * 15));
    world.faceTile(npc, target.x, target.z);
    world.playNpcAnim(npc, 'attack_crush', 2);
    target.currentHp = Math.max(0, target.currentHp - dmg);
    target.skills.hitpoints.boostedLevel = target.currentHp;
    target.dirty = true;
    world.addChat(target, "Verac's flail smashes right through your Protection Prayer!", 'alert');
    world.queueHitsplat(
      { targetKind: 0, targetId: target.id, damage: dmg, hitType: HitsplatKind.DAMAGE },
      target.plane,
      target.x,
      target.z
    );
    world.sendSkills(target);
    if (target.currentHp <= 0) {
      world.handlePlayerDeath(target, null);
    } else {
      playPlayerBlockAnim(world, target, 2);
    }
    return true;
  }

  return false;
}

// --- Giant Mole <50% HP Burrowing Mechanic ---
const moleBurrowCooldown = new Map<number, number>();

function isWalkableSize2(world: WorldHost, plane: Plane, x: number, z: number): boolean {
  for (let ox = 0; ox < 2; ox++) {
    for (let oz = 0; oz < 2; oz++) {
      const tx = x + ox;
      const tz = z - oz;
      if (tx < 815 || tx > 1020 || tz < 5 || tz > 1015) return false;
      const f = world.map.collision[getTileIndex(plane, tx, tz)];
      if ((f & FULL_WALK_BLOCK) !== 0) return false;
      if ((f & CollisionFlag.NPC_BLOCKED) !== 0) return false;
    }
  }
  return true;
}

function compassDirection(dx: number, dz: number): string {
  const ns = dz < -3 ? 'north' : dz > 3 ? 'south' : '';
  const ew = dx > 3 ? 'east' : dx < -3 ? 'west' : '';
  return ns && ew ? `${ns}-${ew}` : ns || ew || 'nearby';
}

/**
 * Call whenever a player damages an NPC: triggers Giant Mole burrowing to another chamber at <50% HP!
 */
export function onBonusNpcDamaged(
  world: WorldHost,
  npc: ServerNpc,
  attacker: ServerPlayer,
  damage: number
): void {
  if (damage <= 0 || npc.dead || npc.typeId !== 'giant_mole') return;
  if (npc.hp > Math.floor(npc.maxHp * 0.5)) return;

  const readyAt = moleBurrowCooldown.get(npc.id) ?? 0;
  if (world.tick < readyAt) return;
  if (Math.random() >= 0.25) return;

  // Prefer exact exported DUNGEON_PORTALS.giantMoleLair.chambers (#465), with offset fallback!
  const validTargets: { x: number; z: number }[] = [];
  const chambers = (
    DUNGEON_PORTALS as unknown as {
      giantMoleLair?: { chambers?: readonly { x: number; z: number }[] };
    }
  ).giantMoleLair?.chambers;
  if (chambers && chambers.length > 0) {
    for (const ch of chambers) {
      if (Math.hypot(ch.x - npc.x, ch.z - npc.z) < 7) continue;
      if (isWalkableSize2(world, npc.plane, ch.x, ch.z)) {
        validTargets.push({ x: ch.x, z: ch.z });
      }
    }
  }
  if (validTargets.length === 0) {
    const offsets: readonly [number, number][] = [
      [-16, -12], [16, -12], [-16, 12], [16, 12],
      [0, -14], [0, 14], [-18, 0], [18, 0],
      [-10, -8], [10, 8], [-10, 8], [10, -8],
    ];
    for (const [ox, oz] of offsets) {
      const cx = npc.spawnX + ox;
      const cz = npc.spawnZ + oz;
      if (Math.hypot(cx - npc.x, cz - npc.z) < 7) continue;
      if (isWalkableSize2(world, npc.plane, cx, cz)) {
        validTargets.push({ x: cx, z: cz });
      }
    }
  }
  if (validTargets.length === 0) return;

  const dest = validTargets[Math.floor(Math.random() * validTargets.length)];
  const dir = compassDirection(dest.x - npc.x, dest.z - npc.z);

  world.queueOverhead(
    { entityKind: 1, entityId: npc.id, color: 1, effect: 0, text: '*Burrows underground!*' },
    npc.plane,
    npc.x,
    npc.z
  );
  world.broadcastSfx(npc.plane, npc.x, npc.z, 'mole_burrow', 18);

  world.moveNpc(npc, dest.x, dest.z, npc.plane);
  npc.combatTargetPlayerId = null;
  if (attacker.combatTargetKind === 'npc' && attacker.combatTargetId === npc.id) {
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
  }
  moleBurrowCooldown.set(npc.id, world.tick + 12);

  for (const p of world.getNearbyPlayers(npc.plane, attacker.x, attacker.z, 24)) {
    world.addChat(
      p,
      `The Giant Mole dives underground and burrows to the ${dir}!`,
      'milestone'
    );
  }
}

// --- Falador Park Mole Hill Spade Digging ---
export function handleBonusSpadeDig(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const onFaladorHill = isFaladorMoleHill(player.plane, player.x, player.z, 2);
  let nearHillProp = onFaladorHill;
  if (!nearHillProp && player.plane === 0) {
    for (const obj of world.map.objects) {
      if (
        obj.plane === 0 &&
        (obj.modelId === 'mole_hill' || obj.questTag === 'falador_mole_hill') &&
        Math.max(Math.abs(obj.x - player.x), Math.abs(obj.z - player.z)) <= 2
      ) {
        nearHillProp = true;
        break;
      }
    }
  }
  if (!nearHillProp) return false;

  const entry = getDungeonPortal('giantMoleLair', 'entry');
  if (!entry) {
    world.addChat(player, 'You dig into the mole hill, discovering fresh tunnels below Falador Park.');
    return true;
  }

  world.playPlayerAnim(player, 'dig_spade', 2);
  world.teleportPlayer(player, entry.plane, entry.x, entry.z);
  world.sendSfx(player, 'bury_bones', entry.x, entry.z);
  world.addChat(
    player,
    "You dig through the Falador Park mole hill and tumble straight into the Giant Mole's Lair!",
    'milestone'
  );
  return true;
}

// --- Warriors' Guild Sequential Bronze -> Dragon Defenders + Barrows Kill Tracking + Tree Spirit ---
function getNextDefenderToDrop(world: WorldHost, player: ServerPlayer): string {
  let highestIdx = -1;
  for (let i = 0; i < DEFENDER_LADDER.length; i++) {
    if (ownsAnywhere(world, player, DEFENDER_LADDER[i])) {
      highestIdx = i;
    }
  }
  const nextIdx = Math.min(DEFENDER_LADDER.length - 1, highestIdx + 1);
  return DEFENDER_LADDER[nextIdx];
}

export function onBonusNpcKilled(
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
): boolean {
  const typeId = npc.typeId;

  // 1. Warriors' Guild Cyclops -> Sequential Bronze -> Dragon Defender!
  if (typeId === 'cyclops') {
    const nextDef = getNextDefenderToDrop(world, killer);
    // Count kills since last defender drop via 3-bit flag counter (pity guarantee every 5 kills!)
    let streak = 0;
    for (let b = 0; b < 3; b++) {
      if (killer.tutorialFlags[`wg_cyc_b${b}`]) streak |= 1 << b;
    }
    streak++;
    const dropped = streak >= 5 || Math.random() < 0.25;
    if (dropped) {
      for (let b = 0; b < 3; b++) delete killer.tutorialFlags[`wg_cyc_b${b}`];
      world.addGroundItem(nextDef, 1, npc.plane, npc.x, npc.z, {
        ownerPlayerId: killer.id,
        publicTicks: 100,
        despawnTicks: 240,
      });
      const defName = getItem(nextDef)?.name ?? nextDef;
      world.sendSfx(killer, 'defender_drop', npc.x, npc.z);
      world.addChat(
        killer,
        `The Cyclops dropped a gleaming ${defName}! Pick it up and keep climbing the Defender ladder!`,
        'milestone'
      );
      if (getStage(killer, 'warriors_guild_defenders') === 1) {
        setStage(world, killer, 'warriors_guild_defenders', 2);
        world.addChat(
          killer,
          'Show your new Defender to Kamfreena to earn your Warriors\' Guild commendation!',
          'milestone'
        );
      }
    } else {
      for (let b = 0; b < 3; b++) {
        if ((streak & (1 << b)) !== 0) killer.tutorialFlags[`wg_cyc_b${b}`] = true;
        else delete killer.tutorialFlags[`wg_cyc_b${b}`];
      }
    }
    killer.dirty = true;
    return true;
  }

  // 2. Barrows Brothers kill tracking -> boosts Barrows Reward Chest!
  if ((BARROWS_BROTHERS as readonly string[]).includes(typeId)) {
    killer.tutorialFlags[`barrows_killed_${typeId}`] = true;
    killer.dirty = true;
    const count = BARROWS_BROTHERS.filter(
      (b) => killer.tutorialFlags[`barrows_killed_${b}`]
    ).length;
    world.addChat(
      killer,
      `You vanquished ${npc.archetype.name}! (${count}/6 Barrows Brothers defeated — loot the central Barrows Reward Chest!)`,
      'milestone'
    );
    return true;
  }

  // 3. Lost City Tree Spirit
  if (typeId === 'tree_spirit') {
    killer.tutorialFlags.lost_city_spirit_slain = true;
    killer.dirty = true;
    if (!ownsAnywhere(world, killer, 'dramen_branch')) {
      giveItemSafe(world, killer, 'dramen_branch', 1);
    }
    world.addChat(
      killer,
      'You defeated the Tree Spirit and claimed a Dramen branch! Use a Knife on it to carve a Dramen staff!',
      'milestone'
    );
    return true;
  }

  return false;
}

// ============================================================================
// 5. OBJECT & ITEM-ON-OBJECT / ITEM-ON-ITEM INTERACTIONS
// ============================================================================
const DRUIDIC_RAW_TO_ENCHANTED: Record<string, string> = {
  raw_beef: 'raw_beef_enchanted',
  raw_rat_meat: 'raw_rat_meat_enchanted',
  raw_bear_meat: 'raw_bear_meat_enchanted',
  raw_chicken: 'raw_chicken_enchanted',
};

function resolveBrotherFromObject(obj: WorldObjectDef): BarrowsBrotherId | null {
  const tag = (obj.questTag ?? '').toLowerCase();
  const name = obj.name.toLowerCase();
  for (const b of BARROWS_BROTHERS) {
    if (tag.includes(b) || name.includes(b)) return b;
  }
  return null;
}

export function handleBonusObjectInteract(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  _action?: string
): boolean {
  const tag = obj.questTag ?? '';

  // 1. Lost City — Lumbridge Swamp Zanaris Shed Portal!
  if (tag === 'zanaris_shed_door' || obj.name.toLowerCase().includes('zanaris shed')) {
    const lcStage = getStage(player, 'lost_city');
    const wieldingDramen = player.equipment.weapon?.itemId === 'dramen_staff';
    const hasDramen = wieldingDramen || (lcStage >= 4 && ownsAnywhere(world, player, 'dramen_staff'));

    if (!hasDramen) {
      world.addChat(
        player,
        'The damp swamp shed hums with faint fairy music... Speak to Shamus nearby and wield a Dramen staff to enter Zanaris!'
      );
      return true;
    }

    const zanarisEntry = getDungeonPortal('zanarisGlade', 'entry');
    if (!zanarisEntry) {
      world.addChat(player, 'Your Dramen staff glows brightly as the shed shimmers with moonlit fairy magic!');
      return true;
    }
    world.playPlayerAnim(player, 'teleport_cast', 3);
    world.teleportPlayer(player, zanarisEntry.plane, zanarisEntry.x, zanarisEntry.z);
    world.sendSfx(player, 'fairy_ring', zanarisEntry.x, zanarisEntry.z);
    if (lcStage >= 1 && lcStage < 3) {
      setStage(world, player, 'lost_city', 3);
      world.addChat(
        player,
        'Your Dramen staff flashes! You step through the shed straight into the moonlit Fairy City of Zanaris! Speak with the Fairy shopkeeper!',
        'milestone'
      );
    } else {
      world.addChat(player, 'Your Dramen staff whisks you into the moonlit Fairy City of Zanaris!', 'milestone');
    }
    return true;
  }

  // 1B. Zanaris Exit Portal & Fairy Mushroom Ring (#465)
  if (tag === 'zanaris_exit_portal') {
    const exit = getDungeonPortal('zanarisGlade', 'surfaceZanarisShedExit') ?? {
      plane: 0 as Plane,
      x: 434,
      z: 897,
    };
    world.playPlayerAnim(player, 'teleport_cast', 3);
    world.teleportPlayer(player, exit.plane, exit.x, exit.z);
    world.sendSfx(player, 'fairy_ring', exit.x, exit.z);
    world.addChat(player, 'You step back through the fairy portal into Lumbridge Swamp.');
    return true;
  }

  if (obj.category === 'fairy_ring' || tag === 'zanaris_fairy_ring') {
    world.playPlayerAnim(player, 'teleport_cast', 3);
    world.sendSfx(player, 'fairy_ring', obj.x, obj.z);
    world.queueOverhead(
      { entityKind: 0, entityId: player.id, color: 2, effect: 0, text: '*Fairy sparkles!*' },
      player.plane,
      player.x,
      player.z
    );
    world.addChat(
      player,
      'The luminous Zanaris Fairy Ring hums with lunar energy! Visit the Fairy Shopkeeper east of the ring for Dragon weapons!',
      'milestone'
    );
    return true;
  }

  // 2. Lost City — Dramen Tree (Summons Tree Spirit -> Awards Dramen Branch!)
  if (obj.modelId === 'dramen_tree' || tag === 'dramen_tree' || obj.name.toLowerCase().includes('dramen tree')) {
    const lcStage = getStage(player, 'lost_city');
    if (lcStage === 0) {
      world.addChat(player, 'A pale enchanted Dramen Tree. Speak with Shamus in Lumbridge Swamp to learn its secret!');
      return true;
    }
    if (lcStage === 1 && !player.tutorialFlags.lost_city_spirit_slain) {
      const nearby = world.getNearbyNpcs(player.plane, obj.x, obj.z, 12);
      const existing = nearby.find(
        (n) => !n.dead && n.typeId === 'tree_spirit' && n.ownerPlayerId === player.id
      );
      if (!existing) {
        const spirit = world.spawnNpc('tree_spirit', player.plane, player.x, player.z + 1, {
          temporary: true,
          ownerPlayerId: player.id,
          despawnTicks: 200,
        });
        if (spirit) {
          spirit.combatTargetPlayerId = player.id;
          world.queueOverhead(
            { entityKind: 1, entityId: spirit.id, color: 1, effect: 0, text: 'You must defeat me before touching this tree!' },
            spirit.plane,
            spirit.x,
            spirit.z
          );
          world.sendSfx(player, 'boss_spawn', spirit.x, spirit.z);
        }
      }
      world.addChat(player, 'A fierce Tree Spirit bursts from the Dramen Tree! Defeat it to cut a Dramen branch!', 'alert');
      return true;
    }

    world.playPlayerAnim(player, 'woodcut', 2);
    giveItemSafe(world, player, 'dramen_branch', 1);
    world.addChat(player, 'You cut a pale Dramen branch from the spirit tree. Use a Knife on it to carve a Dramen staff!');
    return true;
  }

  // 3. Barrows Crypt — Sarcophagi (Summon the 6 Barrows Brothers!)
  if (
    obj.category === 'sarcophagus' ||
    obj.modelId === 'barrows_sarcophagus' ||
    tag.startsWith('barrows_tomb_') ||
    tag.startsWith('barrows_sarcophagus_')
  ) {
    const brother = resolveBrotherFromObject(obj);
    if (!brother) return false;
    if (player.tutorialFlags[`barrows_killed_${brother}`]) {
      world.addChat(player, `This tomb is empty — you have already defeated ${brother.toUpperCase()} on this run!`);
      return true;
    }
    const nearby = world.getNearbyNpcs(player.plane, obj.x, obj.z, 10);
    const active = nearby.find(
      (n) => !n.dead && n.typeId === brother && (!n.ownerPlayerId || n.ownerPlayerId === player.id)
    );
    if (active) {
      active.combatTargetPlayerId = player.id;
      world.addChat(player, `${active.archetype.name} is already risen and glaring right at you!`);
      return true;
    }
    world.playPlayerAnim(player, 'open_interact', 2);
    const spawned = world.spawnNpc(brother, player.plane, player.x, player.z, {
      temporary: true,
      ownerPlayerId: player.id,
      despawnTicks: 180,
    });
    if (spawned) {
      spawned.combatTargetPlayerId = player.id;
      world.sendSfx(player, 'barrows_wight', spawned.x, spawned.z);
      world.queueOverhead(
        { entityKind: 1, entityId: spawned.id, color: 1, effect: 0, text: 'You dare disturb my rest!' },
        spawned.plane,
        spawned.x,
        spawned.z
      );
      world.addChat(player, `${spawned.archetype.name} rises from the ancient sarcophagus!`, 'alert');
    }
    return true;
  }

  // 4. Barrows Crypt — Central Reward Chest (Rolls 24 Iconic Barrows Pieces!)
  if (
    obj.category === 'barrows_chest' ||
    tag === 'barrows_reward_chest' ||
    obj.name.toLowerCase().includes('barrows') && obj.name.toLowerCase().includes('chest')
  ) {
    const slainBrothers = BARROWS_BROTHERS.filter(
      (b) => player.tutorialFlags[`barrows_killed_${b}`]
    );
    if (slainBrothers.length === 0) {
      world.addChat(
        player,
        'The ancient Barrows chest is sealed tight! Defeat at least one Barrows Brother in the surrounding tombs first (defeat all 6 for maximum loot chance!).'
      );
      return true;
    }

    const count = slainBrothers.length;
    // Clear slain flags for the next Barrows run
    for (const b of BARROWS_BROTHERS) {
      delete player.tutorialFlags[`barrows_killed_${b}`];
    }
    player.dirty = true;

    const lootSummary: string[] = [];
    // Guaranteed Barrows runes + coins + bolt racks
    const coinsQty = 1500 + count * 1200 + Math.floor(Math.random() * 2500);
    const deathQty = 15 + count * 12;
    const chaosQty = 30 + count * 20;
    const rackQty = 20 + count * 15;
    giveItemSafe(world, player, 'coins', coinsQty);
    giveItemSafe(world, player, 'death_rune', deathQty);
    giveItemSafe(world, player, 'chaos_rune', chaosQty);
    giveItemSafe(world, player, 'bolt_rack', rackQty);
    lootSummary.push(`${coinsQty.toLocaleString()} Coins`, `${deathQty} Death runes`, `${chaosQty} Chaos runes`, `${rackQty} Bolt racks`);

    // Authentic scaling Barrows piece roll: 15% at 1 brother -> 66% at all 6 brothers!
    const uniqueChance = Math.min(0.68, 0.15 + (count - 1) * 0.105);
    if (Math.random() < uniqueChance) {
      const pieceId =
        BARROWS_REWARD_ITEMS[Math.floor(Math.random() * BARROWS_REWARD_ITEMS.length)];
      giveItemSafe(world, player, pieceId, 1);
      const pieceName = getItem(pieceId)?.name ?? pieceId;
      lootSummary.unshift(`**${pieceName}**`);
      world.broadcastGlobal(
        `${player.displayName} raided the Barrows Crypt (${count}/6 brothers) and pulled ${pieceName}!`,
        'milestone'
      );
    }

    world.playPlayerAnim(player, 'open_interact', 2);
    world.sendSfx(player, 'barrows_chest', obj.x, obj.z);
    world.addChat(
      player,
      `You plunder the Barrows Reward Chest (${count}/6 brothers slain): ${lootSummary.join(', ')}!`,
      'milestone'
    );
    world.savePlayerDirty(player, true);
    return true;
  }

  // 5. Druidic Ritual — Cauldron of Thunder (Click directly to enchant all 4 raw meats!)
  if (
    tag === 'cauldron_of_thunder' ||
    obj.name.toLowerCase().includes('cauldron of thunder')
  ) {
    let dipped = 0;
    for (const [rawId, enchId] of Object.entries(DRUIDIC_RAW_TO_ENCHANTED)) {
      if (world.countItem(player, rawId, { includeNoted: false }) > 0) {
        world.removeItem(player, rawId, 1, { noted: false });
        giveItemSafe(world, player, enchId, 1);
        dipped++;
      }
    }
    if (dipped > 0) {
      world.playPlayerAnim(player, 'cook', 2);
      world.sendSfx(player, 'water_fill', obj.x, obj.z);
      world.addChat(
        player,
        `You dip ${dipped} raw meat${dipped === 1 ? '' : 's'} into the crackling Cauldron of Thunder — they glow bright blue!`,
        'milestone'
      );
    } else {
      world.addChat(
        player,
        'The Cauldron of Thunder crackles with druidic magic. Bring Raw beef, Raw rat meat, Raw bear meat, and Raw chicken to enchant them!'
      );
    }
    return true;
  }

  // 6. Falador Park Mole Hill Look-inside
  if (tag === 'falador_mole_hill' || obj.modelId === 'mole_hill') {
    if (world.countItem(player, 'spade', { includeNoted: false }) > 0) {
      const entry = getDungeonPortal('giantMoleLair', 'entry');
      if (entry) {
        world.playPlayerAnim(player, 'dig_spade', 2);
        world.teleportPlayer(player, entry.plane, entry.x, entry.z);
        world.addChat(
          player,
          "You dig through the mole hill with your Spade and drop into the Giant Mole's Lair!",
          'milestone'
        );
        return true;
      }
    }
    world.addChat(
      player,
      "It looks dark and deep down there! Bring a Spade (check Wyson's shed nearby!) and dig on the mole hill to enter the Giant Mole's Lair!"
    );
    return true;
  }

  // 7. King Black Dragon Lever (Wilderness Lava Maze <-> KBD Lair!)
  if (
    obj.modelId === 'kbd_lever' ||
    tag === 'kbd_lever_in' ||
    tag === 'kbd_lever_out'
  ) {
    const inKbdLair = player.x >= 815;
    const dest = inKbdLair
      ? getDungeonPortal('kbdLair', 'surfaceLavaMazeExit') ?? { plane: 0 as Plane, x: 310, z: 144 }
      : getDungeonPortal('kbdLair', 'entry');
    if (!dest) return false;
    world.playPlayerAnim(player, 'open_interact', 2);
    world.teleportPlayer(player, dest.plane, dest.x, dest.z);
    world.sendSfx(player, 'teleport', dest.x, dest.z);
    world.addChat(
      player,
      inKbdLair
        ? 'You pull the lever and escape back to the Wilderness Lava Maze!'
        : 'You pull the ancient lever and teleport straight into the King Black Dragon\'s fiery Lair! (Equip an Anti-dragon shield!)',
      'milestone'
    );
    return true;
  }

  return false;
}

export function handleBonusItemOnObject(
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

  // 1. Dip raw meat into Cauldron of Thunder
  if (
    (tag === 'cauldron_of_thunder' || obj.name.toLowerCase().includes('cauldron of thunder')) &&
    DRUIDIC_RAW_TO_ENCHANTED[itemId]
  ) {
    const enchId = DRUIDIC_RAW_TO_ENCHANTED[itemId];
    world.removeItem(player, itemId, 1, { slot, noted: false });
    giveItemSafe(world, player, enchId, 1);
    world.playPlayerAnim(player, 'cook', 2);
    world.sendSfx(player, 'water_fill', obj.x, obj.z);
    world.addChat(player, `You dip the meat into the Cauldron of Thunder and pull out ${getItem(enchId)?.name ?? enchId}!`, 'milestone');
    return true;
  }

  // 2. Forge Dragonfire Shield at any Anvil (Draconic visage + Anti-dragon shield!)
  if (
    (obj.category === 'anvil' || obj.modelId === 'anvil') &&
    (itemId === 'draconic_visage' || itemId === 'anti_dragon_shield') &&
    world.countItem(player, 'draconic_visage', { includeNoted: false }) > 0 &&
    world.countItem(player, 'anti_dragon_shield', { includeNoted: false }) > 0
  ) {
    world.removeItem(player, 'draconic_visage', 1, { noted: false });
    world.removeItem(player, 'anti_dragon_shield', 1, { noted: false });
    giveItemSafe(world, player, 'dragonfire_shield', 1);
    world.grantXp(player, 'smithing', 2000);
    world.playPlayerAnim(player, 'smith', 3);
    world.sendSfx(player, 'barrows_chest', obj.x, obj.z);
    world.sendSkills(player);
    world.addChat(
      player,
      'With thunderous strikes on the anvil, you bind the Draconic visage to your Anti-dragon shield — forging a legendary Dragonfire shield! (+2,000 Smithing XP)',
      'milestone'
    );
    return true;
  }

  // 3. Dig on Mole Hill via Spade-on-MoleHill too!
  if (itemId === 'spade' && (obj.modelId === 'mole_hill' || tag === 'falador_mole_hill')) {
    return handleBonusSpadeDig(world, player);
  }

  return false;
}

export const HERBLORE_POTION_RECIPES: readonly {
  herb: string;
  secondary: string;
  output: string;
  reqLevel: number;
  xp: number;
  label: string;
}[] = [
  { herb: 'guam_leaf', secondary: 'eye_of_newt', output: 'attack_potion_4', reqLevel: 3, xp: 25, label: 'Attack potion(4)' },
  { herb: 'guam_leaf', secondary: 'limpwurt_root', output: 'strength_potion_4', reqLevel: 12, xp: 50, label: 'Strength potion(4)' },
  { herb: 'guam_leaf', secondary: 'chocolate_dust', output: 'energy_potion_4', reqLevel: 26, xp: 67.5, label: 'Energy potion(4)' },
  { herb: 'ranarr_weed', secondary: 'white_berries', output: 'defence_potion_4', reqLevel: 30, xp: 75, label: 'Defence potion(4)' },
  { herb: 'ranarr_weed', secondary: 'snape_grass', output: 'prayer_potion_4', reqLevel: 38, xp: 87.5, label: 'Prayer potion(4)' },
  { herb: 'irit_leaf', secondary: 'eye_of_newt', output: 'super_attack_4', reqLevel: 45, xp: 100, label: 'Super attack(4)' },
  { herb: 'irit_leaf', secondary: 'chocolate_dust', output: 'super_energy_4', reqLevel: 52, xp: 117.5, label: 'Super energy(4)' },
  { herb: 'kwuarm', secondary: 'limpwurt_root', output: 'super_strength_4', reqLevel: 55, xp: 125, label: 'Super strength(4)' },
  { herb: 'cadantine', secondary: 'white_berries', output: 'super_defence_4', reqLevel: 66, xp: 150, label: 'Super defence(4)' },
  { herb: 'lantadyme', secondary: 'dragon_scale_dust', output: 'antifire_potion_4', reqLevel: 69, xp: 157.5, label: 'Antifire potion(4)' },
  { herb: 'cadantine', secondary: 'birds_nest', output: 'saradomin_brew_4', reqLevel: 81, xp: 180, label: 'Saradomin brew(4)' },
];

export function handleBonusItemOnItem(
  world: WorldHost,
  player: ServerPlayer,
  slotA: number,
  slotB: number
): boolean {
  if (!isValidSlot(slotA, INVENTORY_SIZE) || !isValidSlot(slotB, INVENTORY_SIZE)) return false;
  const a = player.inventory[slotA];
  const b = player.inventory[slotB];
  if (!a || !b || a.noted || b.noted) return false;
  const pair = (x: string, y: string) =>
    (a.itemId === x && b.itemId === y) || (a.itemId === y && b.itemId === x);

  // 1. Knife + Dramen Branch -> Dramen Staff!
  if (pair('knife', 'dramen_branch')) {
    world.removeItem(player, 'dramen_branch', 1, { noted: false });
    giveItemSafe(world, player, 'dramen_staff', 1);
    world.grantXp(player, 'crafting', 120);
    world.sendSkills(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    if (getStage(player, 'lost_city') === 1) {
      setStage(world, player, 'lost_city', 2);
    }
    world.addChat(
      player,
      'You carve the Dramen branch into a glowing Dramen staff! Equip it and enter the Lumbridge Swamp shed to reach Zanaris!',
      'milestone'
    );
    return true;
  }

  // 1b. Knife + Chocolate Bar -> Chocolate Dust (for Energy/Super Energy potions & Chocolate Cake!)
  if (pair('knife', 'chocolate_bar') && ITEMS_BY_ID.chocolate_dust) {
    world.removeItem(player, 'chocolate_bar', 1, { noted: false });
    giveItemSafe(world, player, 'chocolate_dust', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.addChat(player, 'You shave the chocolate bar into fine chocolate dust.');
    return true;
  }

  // 1c. Grapes + Jug of Water -> Unfermented Wine (Lv 35 Cooking; auto-ferments in 12 ticks or click Drink/Eat!)
  if (pair('grapes', 'jug_of_water') && ITEMS_BY_ID.unfermented_wine) {
    if (player.skills.cooking.boostedLevel < 35) {
      world.addChat(player, 'You need a Cooking level of 35 to make wine.');
      return true;
    }
    world.removeItem(player, 'grapes', 1, { noted: false });
    world.removeItem(player, 'jug_of_water', 1, { noted: false });
    giveItemSafe(world, player, 'unfermented_wine', 1);
    schedulePlayerWineFermentation(world, player.id);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'water_fill', player.x, player.z);
    world.addChat(
      player,
      'You squeeze the grapes into the jug of water to make an Unfermented wine. It will finish fermenting shortly (or click Drink/Eat to ferment now!).'
    );
    return true;
  }

  // 1d. Curry Cooking (Lv 60 Cooking, +280 Cooking XP): Stew or Uncooked stew + Onion or Garlic -> Curry!
  if (
    (pair('stew', 'onion') ||
      pair('stew', 'garlic') ||
      pair('uncooked_stew', 'onion') ||
      pair('uncooked_stew', 'garlic')) &&
    ITEMS_BY_ID.curry
  ) {
    if (player.skills.cooking.boostedLevel < 60) {
      world.addChat(player, 'You need a Cooking level of 60 to make Curry.');
      return true;
    }
    const baseStew = a.itemId === 'stew' || b.itemId === 'stew' ? 'stew' : 'uncooked_stew';
    const spiceId = a.itemId === 'onion' || b.itemId === 'onion' ? 'onion' : 'garlic';
    world.removeItem(player, baseStew, 1, { noted: false });
    world.removeItem(player, spiceId, 1, { noted: false });
    giveItemSafe(world, player, 'curry', 1);
    world.grantXp(player, 'cooking', 280);
    world.sendSkills(player);
    world.playPlayerAnim(player, 'cook', 2);
    world.sendSfx(player, 'cook_sizzle', player.x, player.z);
    world.addChat(player, 'You season and simmer the stew into a fiery Curry! (+280 Cooking XP)');
    return true;
  }

  // 2. Draconic Visage + Anti-dragon Shield (with Hammer) -> Dragonfire Shield!
  if (pair('draconic_visage', 'anti_dragon_shield')) {
    if (world.countItem(player, 'hammer', { includeNoted: false }) < 1) {
      world.addChat(player, 'You need a Hammer (or an Anvil) to bind the Draconic visage to your Anti-dragon shield.');
      return true;
    }
    world.removeItem(player, 'draconic_visage', 1, { noted: false });
    world.removeItem(player, 'anti_dragon_shield', 1, { noted: false });
    giveItemSafe(world, player, 'dragonfire_shield', 1);
    world.grantXp(player, 'smithing', 2000);
    world.sendSkills(player);
    world.playPlayerAnim(player, 'smith', 3);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(player, 'You forge the legendary Dragonfire shield! (+2,000 Smithing XP)', 'milestone');
    return true;
  }

  // 3. Taverley Herblore Brewing (real Herblore XP + authentic level checks!)
  for (const r of HERBLORE_POTION_RECIPES) {
    if (pair(r.herb, r.secondary)) {
      if (player.skills.herblore.boostedLevel < r.reqLevel) {
        world.addChat(player, `You need a Herblore level of ${r.reqLevel} to brew ${r.label}.`);
        return true;
      }
      if (world.countItem(player, 'vial_of_water', { includeNoted: false }) < 1) {
        world.addChat(player, `You need a Vial of water in your inventory to brew ${r.label}!`);
        return true;
      }
      world.removeItem(player, r.herb, 1, { noted: false });
      world.removeItem(player, r.secondary, 1, { noted: false });
      world.removeItem(player, 'vial_of_water', 1, { noted: false });
      giveItemSafe(world, player, r.output, 1);
      world.grantXp(player, 'herblore', r.xp);
      world.sendSkills(player);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.sendSfx(player, 'water_fill', player.x, player.z);
      world.addChat(player, `You brew a fresh ${r.label}! (+${r.xp} Herblore XP)`, 'milestone');
      return true;
    }
  }

  return false;
}

// ============================================================================
// 6. ALL 3 PLAYABLE BONUS QUEST DIALOGUES + BONUS SHOPKEEPERS
// ============================================================================
export function buildBonusQuestNpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): ActiveDialogueStep[] | null {
  const typeId = npc.typeId;

  // --- QUEST 23: DRUIDIC RITUAL (Kaqemeex & Sanfew, 4 QP) ---
  if (typeId === 'kaqemeex') {
    const st = getStage(player, 'druidic_ritual');
    if (st === 0) {
      return [
        npcStep(npc, [
          'Greetings, traveller! Welcome to the sacred Stone Circle of Guthix.',
          'The dark wizards of Taverley have tainted our ancient altar, and we require a brave soul to aid our Druidic Ritual.',
        ]),
        npcStep(npc, ['Will you help us cleanse the circle and unlock the secrets of Herblore?'], {
          options: [
            { id: 'accept', label: 'Yes, I am ready to aid the Druidic Ritual!' },
            { id: 'decline', label: 'Not right now.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'druidic_ritual', 1);
              world.sendDialogue(player, npcStep(npc, [
                'Guthix bless you! Please speak with my fellow druid Sanfew in Taverley village just south of here.',
                'He will tell you which four meats must be dipped in the Cauldron of Thunder inside Taverley Dungeon.',
              ]));
            } else {
              world.sendDialogue(player, null);
            }
          },
        }),
      ];
    }
    if (st === 1) {
      return [
        npcStep(npc, [
          'Please visit Sanfew in Taverley south of this circle — he needs four enchanted meats dipped in the Cauldron of Thunder inside Taverley Dungeon!',
        ]),
      ];
    }
    if (st === 2) {
      return [
        npcStep(
          npc,
          [
            'Sanfew sent word that the enchanted meats worked marvels — the Stone Circle shines pure once more!',
            'Accept our blessing, 4 Quest Points, 250 Herblore XP, 2 Prayer Potions, and full mastery of Taverley Herblore & Super Potions!',
          ],
          { onContinue: () => completeBonusQuest(world, player, 'druidic_ritual') }
        ),
      ];
    }
    return [
      npcStep(npc, [
        'Balance be with you, master of the Druidic Ritual! Visit Jatix in Taverley anytime for vials, herbs, and Prayer potions.',
      ]),
    ];
  }

  if (typeId === 'sanfew') {
    const st = getStage(player, 'druidic_ritual');
    if (st === 0) {
      return [
        npcStep(npc, ['Greetings! Speak with Kaqemeex at the Stone Circle north of Taverley if you wish to learn the Druidic Ritual.']),
      ];
    }
    if (st === 1) {
      const needed = [
        'raw_beef_enchanted',
        'raw_rat_meat_enchanted',
        'raw_bear_meat_enchanted',
        'raw_chicken_enchanted',
      ];
      const hasAll = needed.every((id) => world.countItem(player, id, { includeNoted: false }) > 0);
      if (hasAll) {
        return [
          npcStep(
            npc,
            [
              'Magnificent! All four crackling meats from the Cauldron of Thunder!',
              'I shall prepare the purification cauldron at once. Return north to Kaqemeex at the Stone Circle to claim your reward!',
            ],
            {
              onContinue: () => {
                for (const id of needed) {
                  world.removeItem(player, id, 1, { noted: false });
                }
                world.recalcWeight(player);
                world.sendInventory(player);
                setStage(world, player, 'druidic_ritual', 2);
              },
            }
          ),
        ];
      }
      return [
        npcStep(npc, [
          'For the ritual I need four raw meats dipped in the Cauldron of Thunder inside Taverley Dungeon (climb down the ladder SW of Taverley Lake):',
          '- Enchanted beef, Enchanted rat meat, Enchanted bear meat, and Enchanted chicken!',
        ]),
      ];
    }
    return [
      npcStep(npc, [
        st === 2
          ? 'Return to Kaqemeex at the Stone Circle north of Taverley — the ritual is complete!'
          : 'May Guthix guide your potion brewing, adventurer!',
      ]),
    ];
  }

  // --- QUEST 24: LOST CITY (Shamus, Warrior Adventurer & Fairy Shopkeeper, 3 QP) ---
  if (typeId === 'shamus') {
    const st = getStage(player, 'lost_city');
    if (st === 0) {
      return [
        npcStep(npc, [
          'Oi! Careful where you step, big-folk — you nearly squashed Shamus the Leprechaun!',
          'Looking for the fabled Lost City of Zanaris and its Dragon Weapon Market, are ye?',
        ]),
        npcStep(npc, ['Want me to tell you the secret of the wooden shed right here in Lumbridge Swamp?'], {
          options: [
            { id: 'accept', label: 'Yes! Tell me how to enter Zanaris!' },
            { id: 'decline', label: 'Maybe later.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'lost_city', 1);
              world.sendDialogue(player, npcStep(npc, [
                "Hehehe! All ye need is a Dramen Staff carved from a pale Dramen Branch!",
                "Find the Dramen Tree, vanquish its Tree Spirit guardian, carve the branch with a Knife, equip your Dramen Staff, and walk right into the Lumbridge Swamp shed!",
              ]));
            } else {
              world.sendDialogue(player, null);
            }
          },
        }),
      ];
    }
    if (st === 1) {
      if (ownsAnywhere(world, player, 'dramen_staff')) {
        setStage(world, player, 'lost_city', 2);
      }
      return [
        npcStep(npc, [
          'Cut a Dramen Branch from a Dramen Tree (defeat its Tree Spirit!), carve it with a Knife into a Dramen Staff, and wield it inside the Lumbridge Swamp shed!',
          'Need a quick hand? If you already have a Knife and want to summon the Tree Spirit right here in the swamp, I can call it forth!',
        ], {
          options: [
            { id: 'summon_spirit', label: 'Call forth the Tree Spirit so I can win a Dramen Branch!' },
            { id: 'leave', label: 'I will find the Dramen Tree myself.' },
          ],
          onOption: (opt) => {
            world.sendDialogue(player, null);
            if (opt === 'summon_spirit') {
              const spirit = world.spawnNpc('tree_spirit', player.plane, player.x, player.z + 1, {
                temporary: true,
                ownerPlayerId: player.id,
                despawnTicks: 200,
              });
              if (spirit) {
                spirit.combatTargetPlayerId = player.id;
                world.sendSfx(player, 'boss_spawn', spirit.x, spirit.z);
                world.addChat(player, 'Shamus whistles and a fierce Tree Spirit erupts from the swamp roots! Defeat it for a Dramen branch!', 'alert');
              }
            }
          },
        }),
      ];
    }
    if (st === 2) {
      return [
        npcStep(npc, [
          'Grand job carving that Dramen Staff! Equip it in your weapon hand and enter the wooden Zanaris Shed right here in Lumbridge Swamp!',
        ]),
      ];
    }
    return [
      npcStep(npc, ['Enjoy the moonlit markets of Zanaris and those shiny Dragon weapons, adventurer!']),
    ];
  }

  if (typeId === 'warrior_adventurer') {
    return [
      npcStep(npc, [
        'We have been searching Lumbridge Swamp all week for the Lost City of Zanaris!',
        'Rumour has it a cheeky leprechaun named Shamus hides near the swamp shed and knows the secret to entering!',
      ]),
    ];
  }

  if (typeId === 'fairy_shopkeeper') {
    const st = getStage(player, 'lost_city');
    if (st >= 1 && st < 4) {
      return [
        npcStep(
          npc,
          [
            'Welcome, brave mortal, to the moonlit Fairy City of Zanaris!',
            'Few outsiders ever carve a true Dramen Staff and pass through our hidden swamp portal.',
            'Accept 3 Quest Points and permanent access to the Zanaris Dragon Market — Dragon Longswords, Daggers(p++), Battleaxes, Scimitars & more!',
          ],
          {
            onContinue: () => {
              completeBonusQuest(world, player, 'lost_city');
              openShop(world, player, 'zanaris_dragon_market');
            },
          }
        ),
      ];
    }
    return [
      npcStep(npc, ['Welcome to the Zanaris Dragon Market! Would you like to browse our finest Dragon weapons & gear?'], {
        options: [
          { id: 'shop', label: 'Yes, show me the Zanaris Dragon Market!' },
          { id: 'leave', label: 'Just looking around Zanaris.' },
        ],
        onOption: (opt) => {
          world.sendDialogue(player, null);
          if (opt === 'shop') {
            openShop(world, player, 'zanaris_dragon_market');
          }
        },
      }),
    ];
  }

  // --- QUEST 25: WARRIORS' GUILD DEFENDERS (Kamfreena, 1 QP) ---
  if (typeId === 'kamfreena') {
    const st = getStage(player, 'warriors_guild_defenders');
    const nextDef = getNextDefenderToDrop(world, player);
    const nextDefName = getItem(nextDef)?.name ?? nextDef;
    const ownsAnyDefender = DEFENDER_LADDER.some((id) => ownsAnywhere(world, player, id));

    if (st === 0) {
      return [
        npcStep(npc, [
          "Welcome to the Burthorpe Warriors' Guild Cyclops Arena!",
          'Slay the Cyclopes right here on this floor to win off-hand Defenders — climbing sequentially from Bronze all the way to the legendary Dragon Defender!',
        ]),
        npcStep(npc, ['Ready to accept the Warriors\' Guild Defender Trial?'], {
          options: [
            { id: 'accept', label: 'Yes! I will claim my Defenders from the Cyclopes!' },
            { id: 'decline', label: 'Not yet.' },
          ],
          onOption: (opt) => {
            if (opt === 'accept') {
              setStage(world, player, 'warriors_guild_defenders', ownsAnyDefender ? 2 : 1);
              world.sendDialogue(player, npcStep(npc, [
                `Excellent! The Cyclopes right here will now drop your next Defender: ${nextDefName}.`,
                'Return to me once you have claimed a Defender from the Cyclopes!',
              ]));
            } else {
              world.sendDialogue(player, null);
            }
          },
        }),
      ];
    }
    if (st === 1) {
      if (ownsAnyDefender) {
        setStage(world, player, 'warriors_guild_defenders', 2);
      } else {
        return [
          npcStep(npc, [
            `Defeat the Cyclopes right here in the arena! Your next Defender drop is the ${nextDefName}.`,
          ]),
        ];
      }
    }
    if (getStage(player, 'warriors_guild_defenders') === 2) {
      return [
        playerStep(player, ['Look, Kamfreena — I claimed a Defender from the Cyclopes!']),
        npcStep(
          npc,
          [
            "Splendid martial prowess! You have earned your Warriors' Guild Commendation, 1 Quest Point, and 2,500 Attack & Strength XP!",
            `Keep fighting the Cyclopes to climb all the way to Dragon Defender! (Your next drop: ${nextDefName})`,
          ],
          { onContinue: () => completeBonusQuest(world, player, 'warriors_guild_defenders') }
        ),
      ];
    }
    return [
      npcStep(npc, [
        `Welcome back, Guild Champion! Your current Cyclops target drop is: ${nextDefName}.`,
      ]),
    ];
  }

  // --- BONUS SHOPKEEPERS (Jatix & Lidio) ---
  if (typeId === 'jatix') {
    return [
      npcStep(npc, ["Welcome to Jatix's Herblore Shop in Taverley! Need vials, herbs, or Prayer potions?"], {
        options: [
          { id: 'shop', label: 'Yes, let me see your Herblore supplies!' },
          { id: 'leave', label: 'No thanks.' },
        ],
        onOption: (opt) => {
          world.sendDialogue(player, null);
          if (opt === 'shop') openShop(world, player, 'taverley_herblore_shop');
        },
      }),
    ];
  }

  if (typeId === 'lidio') {
    return [
      npcStep(npc, ["Welcome to the Warriors' Guild Supplies! Stock up on Sharks, Super Potions, and Brews!"], {
        options: [
          { id: 'shop', label: 'Yes, show me your combat supplies!' },
          { id: 'leave', label: 'Not right now.' },
        ],
        onOption: (opt) => {
          world.sendDialogue(player, null);
          if (opt === 'shop') openShop(world, player, 'warriors_guild_food');
        },
      }),
    ];
  }

  return null;
}
