// Wave 6 "Ultimate Free Endgame Expansion" Server Gameplay Systems (100% FREE FOR ALL PLAYERS!)
// Strictly additive module exporting clean drop-in hooks for @server-gameplay:
//  1. 6 Legendary New Weapon Special Attacks (+13 total authentic specs):
//     - Armadyl Godsword `The Judgement` (50%, 2x acc, +37.5% max hit!)
//     - Bandos Godsword `Warstrike` (50%, 2x acc, +21% max hit, drains target Defence!)
//     - Saradomin Godsword `Healing Blade` (50%, heals 50% dmg as HP + 25% as Prayer!)
//     - Zamorak Godsword `Ice Cleave` (50%, freezes target solid for 20s / 33 ticks!)
//     - Dragon Claws `Slice and Dice` (50%, authentic 4-hitsplat [h1,h2,h3,h4] cascade!)
//     - Dark Bow `Descent of Darkness` (55%, twin boosted arrows, min 8 dmg w/ Dragon arrows!)
//  2. TzTok-Jad (Lv 702) 2-Stage Telegraphed Prayer-Switch Boss Mechanic (Ranged stomp vs Magic fire!)
//  3. General Graardor (Lv 624) Heavy Melee + AoE Ranged Shockwave + God Wars Altar (10-min full restore!)
//  4. Full Slayer Master System (`vannaka`): 9 scaling tasks, Slayer XP & Points, +15% Slayer Helmet / Black Mask bonus,
//     Enchanted Gem task check, & `slayer_rewards_shop`!
//  5. Godsword Forging (`hilt + godsword_blade`), Whip Vine -> Abyssal Tentacle, Bow Stringing (`bow_string + *_u`),
//     and Full Herblore Brewing (Super Attack/Strength/Defence & Antifire Potions!).

import {
  HitsplatKind,
  INVENTORY_SIZE,
  ProjectileKind,
  type Plane,
  type SlayerTaskState,
  type WorldObjectDef,
} from '../../shared/types.js';
import { playPlayerBlockAnim } from './animHelpers.js';
import {
  WAVE6_BOW_STRINGING_RECIPES,
  WAVE6_HERBLORE_RECIPES,
  WAVE6_SPEC_WEAPON_IDS,
} from '../../shared/wave6_endgame.js';
import { getItem, type ItemDef, type SpecialAttackDef } from '../../shared/items.js';
import { DUNGEON_PORTALS } from '../../shared/regions/dungeons.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { applyPoisonToNpc, applyPoisonToPlayer } from './bonus_expansion.js';
import { openShop } from './shops.js';
import { isValidSlot } from './security.js';

// ============================================================================
// PORTAL LOOKUP HELPER (Auto-binds dynamically as dungeons.ts exports Wave 6 realms)
// ============================================================================
type PortalDict = Record<
  string,
  Record<string, { plane: Plane; x: number; z: number }> | undefined
>;

function getWave6Portal(
  realm: string,
  key = 'entry'
): { plane: Plane; x: number; z: number } | null {
  const dict = DUNGEON_PORTALS as unknown as PortalDict;
  const t = dict[realm]?.[key];
  return t ? { plane: t.plane, x: t.x, z: t.z } : null;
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

// ============================================================================
// 1. WAVE 6 LEGENDARY WEAPON SPECIAL ATTACKS (GODSWORDS, DRAGON CLAWS, DARK BOW)
// ============================================================================
export function isWave6AuthenticSpecWeapon(weaponId: string | undefined): boolean {
  return Boolean(weaponId && WAVE6_SPEC_WEAPON_IDS.has(weaponId));
}

export function getWave6SpecialAttack(
  weapon: ItemDef | undefined
): SpecialAttackDef | undefined {
  if (!weapon?.specialAttack) return undefined;
  if (!WAVE6_SPEC_WEAPON_IDS.has(weapon.id)) return undefined;
  return weapon.specialAttack;
}

export function getWave6SpecSfx(specId: SpecialAttackDef['id'] | undefined): string | null {
  switch (specId) {
    case 'the_judgement':
      return 'spec_ags';
    case 'warstrike':
      return 'spec_bgs';
    case 'healing_blade':
      return 'spec_sgs';
    case 'ice_cleave':
      return 'spec_ags';
    case 'slice_and_dice':
      return 'spec_dclaws';
    case 'descent_of_darkness':
      return 'spec_dbow';
    default:
      return null;
  }
}

/**
 * Authentic OSRS Dragon Claws 4-hit roll cascade [h1, h2, h3, h4]!
 * - Roll 1 passes: [h1, floor(h1/2), floor(h1/4), floor(h1/4)+1] where h1 in [max/2 .. max-1]
 * - Roll 2 passes: [0, h2, floor(h2/2), floor(h2/2)+1] where h2 in [3*max/8 .. 7*max/8]
 * - Roll 3 passes: [0, 0, h3, h3+1] where h3 in [max/4 .. 3*max/4]
 * - Roll 4 passes: [0, 0, 0, h4] where h4 in [max/4 .. 5*max/4]
 * - All 4 miss: [0, 0, 1, 1] (50%) or [0, 0, 0, 0]
 */
export function rollDragonClawsFourHits(
  hitChance: number,
  maxHit: number
): [number, number, number, number] {
  const m = Math.max(4, Math.floor(maxHit));
  if (Math.random() < hitChance) {
    const h1 = Math.floor(m * 0.5) + Math.floor(Math.random() * Math.max(1, Math.floor(m * 0.5)));
    const h2 = Math.floor(h1 / 2);
    const h3 = Math.floor(h2 / 2);
    const h4 = h3 + 1;
    return [h1, h2, h3, h4];
  }
  if (Math.random() < hitChance) {
    const h2 = Math.floor(m * 0.375) + Math.floor(Math.random() * Math.max(1, Math.floor(m * 0.5)));
    const h3 = Math.floor(h2 / 2);
    const h4 = h3 + 1;
    return [0, h2, h3, h4];
  }
  if (Math.random() < hitChance) {
    const h3 = Math.floor(m * 0.25) + Math.floor(Math.random() * Math.max(1, Math.floor(m * 0.5)));
    return [0, 0, h3, h3 + 1];
  }
  if (Math.random() < hitChance) {
    const h4 = Math.floor(m * 0.25) + Math.floor(Math.random() * Math.max(1, m));
    return [0, 0, 0, h4];
  }
  return Math.random() < 0.5 ? [0, 0, 1, 1] : [0, 0, 0, 0];
}

/**
 * Executes the 4-hitsplat Dragon Claws `Slice and Dice` cascade cleanly against an NPC or Player.
 * Returns total damage dealt so caller can award combat XP & handle death/drops!
 */
export function executeDragonClawsSpec(
  world: WorldHost,
  attacker: ServerPlayer,
  targetKind: 'npc' | 'player',
  target: ServerNpc | ServerPlayer,
  hitChance: number,
  maxHit: number,
  damageMult = 1.0
): { hits: [number, number, number, number]; totalDamage: number } {
  const rawHits = rollDragonClawsFourHits(hitChance, Math.max(4, Math.floor(maxHit * damageMult)));
  const applied: [number, number, number, number] = [0, 0, 0, 0];
  let totalDamage = 0;

  world.broadcastSfx(attacker.plane, attacker.x, attacker.z, 'spec_dclaws', 16);

  if (targetKind === 'npc') {
    const npc = target as ServerNpc;
    for (let i = 0; i < 4; i++) {
      if (npc.dead || npc.hp <= 0) break;
      const dmg = Math.min(npc.hp, rawHits[i]);
      applied[i] = dmg;
      npc.hp = Math.max(0, npc.hp - dmg);
      totalDamage += dmg;
      if (dmg > 0) {
        npc.damageContributors.set(
          attacker.id,
          (npc.damageContributors.get(attacker.id) ?? 0) + dmg
        );
      }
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
    }
  } else {
    const victim = target as ServerPlayer;
    for (let i = 0; i < 4; i++) {
      if (victim.dead || victim.currentHp <= 0) break;
      const dmg = Math.min(victim.currentHp, rawHits[i]);
      applied[i] = dmg;
      victim.currentHp = Math.max(0, victim.currentHp - dmg);
      victim.skills.hitpoints.boostedLevel = victim.currentHp;
      totalDamage += dmg;
      if (dmg > 0) {
        world.recordPvpDamage(victim, attacker.id, dmg);
      }
      world.queueHitsplat(
        {
          targetKind: 0,
          targetId: victim.id,
          damage: dmg,
          hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
        },
        victim.plane,
        victim.x,
        victim.z
      );
    }
    victim.dirty = true;
    world.sendSkills(victim);
  }

  return { hits: applied, totalDamage };
}

/**
 * Call after a Wave 6 Special Attack resolves (AGS / BGS / SGS / ZGS / Dark Bow / Abyssal Tentacle):
 *  - BGS `Warstrike`: drains target Defence by damage dealt!
 *  - SGS `Healing Blade`: heals 50% of damage dealt as HP (min 10) + 25% as Prayer (min 5)!
 *  - ZGS `Ice Cleave`: freezes target solid for 33 ticks (~20s)!
 *  - Abyssal Tentacle: 25% chance to inflict strong Poison (6 -> 1)!
 */
export function applyWave6SpecialPostHit(
  world: WorldHost,
  attacker: ServerPlayer,
  targetKind: 'npc' | 'player',
  target: ServerNpc | ServerPlayer,
  weapon: ItemDef | undefined,
  usedSpec: SpecialAttackDef | undefined,
  totalDamage: number
): void {
  // Abyssal Tentacle natural poison proc
  if (weapon?.id === 'abyssal_tentacle' && totalDamage > 0 && Math.random() < 0.25) {
    if (targetKind === 'npc') {
      applyPoisonToNpc(world, target as ServerNpc, 6, attacker.id);
    } else {
      applyPoisonToPlayer(world, target as ServerPlayer, 6, attacker.id);
    }
  }

  if (!usedSpec) return;

  // Bandos Godsword — Warstrike: drain target Defence!
  if (usedSpec.id === 'warstrike' && totalDamage > 0) {
    if (targetKind === 'npc') {
      const npc = target as ServerNpc;
      const before = npc.currentDefence;
      npc.currentDefence = Math.max(1, npc.currentDefence - totalDamage);
      world.addChat(
        attacker,
        `Your Warstrike shatters ${npc.archetype.name}'s Defence (${before} → ${npc.currentDefence})!`
      );
    } else {
      const victim = target as ServerPlayer;
      const def = victim.skills.defence;
      def.boostedLevel = Math.max(1, def.boostedLevel - totalDamage);
      world.sendSkills(victim);
      world.addChat(victim, 'A Bandos godsword Warstrike shatters your Defence!', 'alert');
      world.addChat(attacker, `Your Warstrike drains ${victim.displayName}'s Defence!`);
    }
  }

  // Saradomin Godsword — Healing Blade: heal 50% HP (min 10) + 25% Prayer (min 5)!
  if (usedSpec.id === 'healing_blade' && totalDamage > 0) {
    const healHp = Math.max(10, Math.floor(totalDamage * (usedSpec.healsPct ?? 0.5)));
    const healPray = Math.max(5, Math.floor(totalDamage * 0.25));
    const maxHp = attacker.skills.hitpoints.level;
    const maxPray = attacker.skills.prayer.level;
    const actualHp = Math.min(maxHp - attacker.currentHp, healHp);
    attacker.currentHp = Math.min(maxHp, attacker.currentHp + healHp);
    attacker.skills.hitpoints.boostedLevel = attacker.currentHp;
    attacker.currentPrayer = Math.min(maxPray, attacker.currentPrayer + healPray);
    attacker.skills.prayer.boostedLevel = attacker.currentPrayer;
    attacker.dirty = true;
    if (actualHp > 0) {
      world.queueHitsplat(
        { targetKind: 0, targetId: attacker.id, damage: actualHp, hitType: HitsplatKind.HEAL },
        attacker.plane,
        attacker.x,
        attacker.z
      );
    }
    world.sendSkills(attacker);
    world.sendPrayers(attacker);
    world.addChat(
      attacker,
      `Saradomin's Healing Blade restores +${healHp} Hitpoints and +${healPray} Prayer!`,
      'milestone'
    );
  }

  // Zamorak Godsword — Ice Cleave: freeze target solid for 33 ticks (~20 seconds)!
  if (usedSpec.id === 'ice_cleave' && totalDamage > 0) {
    const freezeTicks = usedSpec.freezesTicks ?? 33;
    if (targetKind === 'npc') {
      const npc = target as ServerNpc;
      npc.bindUntilTick = Math.max(npc.bindUntilTick, world.tick + freezeTicks);
      world.addChat(attacker, `Your Ice Cleave freezes ${npc.archetype.name} in solid ice!`);
    } else {
      const victim = target as ServerPlayer;
      victim.bindUntilTick = Math.max(victim.bindUntilTick, world.tick + freezeTicks);
      world.addChat(victim, 'You have been frozen solid by Zamorak\'s Ice Cleave!', 'alert');
      world.addChat(attacker, `Your Ice Cleave freezes ${victim.displayName} solid!`);
    }
  }
}

/**
 * Dark Bow `Descent of Darkness` minimum per-arrow damage floor (8 w/ Dragon arrows, 5 w/ other arrows!).
 */
export function getDarkBowSpecMinHit(ammoItemId: string | undefined): number {
  return ammoItemId === 'dragon_arrows' ? 8 : 5;
}

// ============================================================================
// 2. TZTOK-JAD (LV 702) TELEGRAPHED BOSS & GENERAL GRAARDOR (LV 624) MECHANICS
// ============================================================================
interface PendingJadAttack {
  npcId: number;
  targetPlayerId: number;
  style: 'ranged' | 'magic';
  impactTick: number;
}

const pendingJadAttacks = new Map<number, PendingJadAttack>();

/**
 * Call once per server tick from `tickWorldSystems(world)` to resolve telegraphed TzTok-Jad attacks!
 */
export function tickWave6Bosses(world: WorldHost): void {
  for (const [npcId, pending] of pendingJadAttacks) {
    const npc = world.getNpcById(npcId);
    const target = world.getPlayerById(pending.targetPlayerId);
    if (!npc || npc.dead || !target || target.dead || npc.plane !== target.plane) {
      pendingJadAttacks.delete(npcId);
      continue;
    }
    if (world.tick < pending.impactTick) continue;
    pendingJadAttacks.delete(npcId);

    const correctPrayer =
      pending.style === 'ranged'
        ? target.activePrayers.includes('protect_from_missiles')
        : target.activePrayers.includes('protect_from_magic');

    world.queueProjectile({
      srcX: npc.x,
      srcZ: npc.z,
      dstX: target.x,
      dstZ: target.z,
      plane: npc.plane,
      kind: pending.style === 'ranged' ? ProjectileKind.EARTH_BLAST : ProjectileKind.DRAGONFIRE,
      ticks: 1,
    });

    if (correctPrayer) {
      playPlayerBlockAnim(world, target, 2);
      world.queueHitsplat(
        { targetKind: 0, targetId: target.id, damage: 0, hitType: HitsplatKind.MISS },
        target.plane,
        target.x,
        target.z
      );
      world.addChat(
        target,
        `Your ${pending.style === 'ranged' ? 'Protect from Missiles' : 'Protect from Magic'} completely blocks TzTok-Jad's attack!`,
        'milestone'
      );
    } else {
      const rawDmg = 35 + Math.floor(Math.random() * 63); // Authentic 35..97 massive hit!
      const dmg = Math.min(target.currentHp, rawDmg);
      target.currentHp = Math.max(0, target.currentHp - dmg);
      target.skills.hitpoints.boostedLevel = target.currentHp;
      target.dirty = true;
      world.queueHitsplat(
        { targetKind: 0, targetId: target.id, damage: dmg, hitType: HitsplatKind.DAMAGE },
        target.plane,
        target.x,
        target.z
      );
      world.addChat(
        target,
        `TzTok-Jad's devastating ${pending.style.toUpperCase()} attack slams into you for ${dmg} damage! Watch his telegraphs & pray!`,
        'alert'
      );
      world.sendSkills(target);
      if (target.currentHp <= 0) {
        world.handlePlayerDeath(target, null);
      } else {
        playPlayerBlockAnim(world, target, 2);
      }
    }
  }
}

const GRAARDOR_SHOUTS = [
  'Death to our enemies!',
  'Brargh!',
  'Break their bones!',
  'For the glory of Bandos!',
  'Split their skulls!',
  'CHAAARGE!',
] as const;

/**
 * Call inside `npcAI.ts` when an NPC executes its attack on a player.
 * Handles:
 *  - TzTok-Jad (`tztok_jad`): explicit 4-tick telegraphed Ranged vs Magic attack (0 dmg if right prayer, massive if wrong!)
 *  - General Graardor (`general_graardor`): heavy Bandos melee smash (65%) + AoE Ranged ground-stomp shockwave (35%)!
 * Returns `true` if handled here so caller skips default melee roll.
 */
export function tryExecuteWave6BossAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): boolean {
  const typeId = npc.archetype.typeId;

  // 1. TzTok-Jad — Telegraphed Ranged / Magic Prayer-Switch Mechanic!
  if (typeId === 'tztok_jad') {
    if (pendingJadAttacks.has(npc.id)) {
      return true; // Wait for current telegraphed hit to land!
    }
    const style: 'ranged' | 'magic' = Math.random() < 0.5 ? 'ranged' : 'magic';
    world.faceTile(npc, target.x, target.z);
    if (style === 'ranged') {
      world.playNpcAnim(npc, 'attack_crush', 3);
      world.broadcastSfx(npc.plane, npc.x, npc.z, 'jad_ranged_warn', 20);
      world.queueOverhead(
        { entityKind: 1, entityId: npc.id, color: 1, effect: 0, text: '*SLAMS FRONT LEGS — RANGED!*' },
        npc.plane,
        npc.x,
        npc.z
      );
      world.addChat(
        target,
        'TzTok-Jad slams his front legs — RANGED attack incoming! Use Protect from Missiles!',
        'alert'
      );
    } else {
      world.playNpcAnim(npc, 'attack_magic', 3);
      world.broadcastSfx(npc.plane, npc.x, npc.z, 'jad_magic_warn', 20);
      world.queueOverhead(
        { entityKind: 1, entityId: npc.id, color: 1, effect: 0, text: '*REARS UP IN FIRE — MAGIC!*' },
        npc.plane,
        npc.x,
        npc.z
      );
      world.addChat(
        target,
        'TzTok-Jad rears up with molten fire — MAGIC attack incoming! Use Protect from Magic!',
        'alert'
      );
    }
    pendingJadAttacks.set(npc.id, {
      npcId: npc.id,
      targetPlayerId: target.id,
      style,
      impactTick: world.tick + 4, // 2.4s generous reaction window!
    });
    return true;
  }

  // 2. General Graardor — Heavy Melee Smash + AoE Ranged Ground-Stomp Shockwave!
  if (typeId === 'general_graardor') {
    const dist = Math.max(Math.abs(target.x - npc.x), Math.abs(target.z - npc.z));
    const useShockwave = dist > npc.archetype.size || Math.random() < 0.35;
    world.faceTile(npc, target.x, target.z);
    world.broadcastSfx(npc.plane, npc.x, npc.z, 'graardor_slam', 18);

    if (Math.random() < 0.45) {
      const shout = GRAARDOR_SHOUTS[Math.floor(Math.random() * GRAARDOR_SHOUTS.length)];
      world.queueOverhead(
        { entityKind: 1, entityId: npc.id, color: 0, effect: 0, text: shout },
        npc.plane,
        npc.x,
        npc.z
      );
    }

    if (useShockwave) {
      // AoE Ranged Shockwave hitting ALL players within 8 tiles!
      world.playNpcAnim(npc, 'attack_crush', 2);
      const victims = world.getNearbyPlayers(npc.plane, npc.x, npc.z, 8);
      for (const p of victims) {
        if (p.dead) continue;
        world.queueProjectile({
          srcX: npc.x,
          srcZ: npc.z,
          dstX: p.x,
          dstZ: p.z,
          plane: npc.plane,
          kind: ProjectileKind.EARTH_BLAST,
          ticks: 1,
        });
        const protectedRanged = p.activePrayers.includes('protect_from_missiles');
        const dmg = protectedRanged
          ? 0
          : Math.min(p.currentHp, Math.random() < 0.65 ? Math.floor(Math.random() * 36) : 0);
        p.currentHp = Math.max(0, p.currentHp - dmg);
        p.skills.hitpoints.boostedLevel = p.currentHp;
        p.dirty = true;
        world.queueHitsplat(
          {
            targetKind: 0,
            targetId: p.id,
            damage: dmg,
            hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
          },
          p.plane,
          p.x,
          p.z
        );
        world.addChat(
          p,
          protectedRanged
            ? 'Your Protect from Missiles deflects General Graardor\'s shockwave!'
            : 'General Graardor slams the ground with a thunderous ranged shockwave!',
          protectedRanged ? 'game' : 'alert'
        );
        world.sendSkills(p);
        if (p.currentHp <= 0) {
          world.handlePlayerDeath(p, null);
        } else {
          playPlayerBlockAnim(world, p, 2);
        }
      }
      return true;
    }

    // Colossal Melee Smash (0 with Protect from Melee, up to 60 unprayed!)
    world.playNpcAnim(npc, 'attack_slash', 2);
    const protectedMelee = target.activePrayers.includes('protect_from_melee');
    const dmg = protectedMelee
      ? 0
      : Math.min(target.currentHp, Math.random() < 0.65 ? Math.floor(Math.random() * 61) : 0);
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

  return false;
}

// ============================================================================
// 3. FULL SLAYER MASTER SYSTEM (`vannaka` + Slayer Helmet / Black Mask +15%!)
// ============================================================================
export interface SlayerTaskDef {
  npcTypeId: string;
  label: string;
  minQty: number;
  maxQty: number;
  minCombat: number;
  xpPerKill: number;
  hint: string;
}

export const VANNAKA_SLAYER_TASKS: readonly SlayerTaskDef[] = [
  { npcTypeId: 'hill_giant', label: 'Hill giants', minQty: 15, maxQty: 28, minCombat: 1, xpPerKill: 35, hint: 'Edgeville Dungeon (Brass Key hut west of Varrock)' },
  { npcTypeId: 'moss_giant', label: 'Moss giants', minQty: 15, maxQty: 26, minCombat: 20, xpPerKill: 60, hint: 'Varrock Sewers or Crandor Island' },
  { npcTypeId: 'lesser_demon', label: 'Lesser demons', minQty: 16, maxQty: 28, minCombat: 35, xpPerKill: 79, hint: 'Karamja Volcano Dungeon' },
  { npcTypeId: 'blue_dragon', label: 'Blue dragons', minQty: 12, maxQty: 22, minCombat: 45, xpPerKill: 107.5, hint: 'Taverley Dungeon (bring an Anti-dragon shield!)' },
  { npcTypeId: 'hellhound', label: 'Hellhounds', minQty: 14, maxQty: 25, minCombat: 50, xpPerKill: 116, hint: 'Taverley Dungeon Wing 3' },
  { npcTypeId: 'black_demon', label: 'Black demons', minQty: 12, maxQty: 22, minCombat: 60, xpPerKill: 157, hint: 'Taverley Dungeon Wing 4' },
  { npcTypeId: 'gargoyle', label: 'Gargoyles', minQty: 15, maxQty: 28, minCombat: 55, xpPerKill: 105, hint: 'Morytania Slayer Tower (east of Paterdomus)' },
  { npcTypeId: 'abyssal_demon', label: 'Abyssal demons', minQty: 15, maxQty: 28, minCombat: 65, xpPerKill: 150, hint: 'Morytania Slayer Tower (east of Paterdomus)' },
  { npcTypeId: 'king_black_dragon', label: 'King Black Dragons', minQty: 3, maxQty: 5, minCombat: 75, xpPerKill: 258, hint: 'KBD Lair via Wilderness Lava Maze lever' },
];

const playerSlayerState = new Map<number, Required<Pick<SlayerTaskState, 'slayerPoints'>> & {
  slayerTask: string | null;
  slayerRemaining: number;
  tasksCompleted: number;
}>();

export function getPlayerSlayerState(playerId: number): {
  slayerTask: string | null;
  slayerRemaining: number;
  slayerPoints: number;
  tasksCompleted: number;
} {
  let st = playerSlayerState.get(playerId);
  if (!st) {
    st = { slayerTask: null, slayerRemaining: 0, slayerPoints: 0, tasksCompleted: 0 };
    playerSlayerState.set(playerId, st);
  }
  return st;
}

export function clearPlayerWave6Runtime(playerId: number): void {
  for (const [npcId, pending] of pendingJadAttacks) {
    if (pending.targetPlayerId === playerId) pendingJadAttacks.delete(npcId);
  }
  godwarsAltarReadyTick.delete(playerId);
  playerSlayerState.delete(playerId);
}

export function assignVannakaSlayerTask(
  world: WorldHost,
  player: ServerPlayer,
  forceReroll = false
): SlayerTaskDef {
  const st = getPlayerSlayerState(player.id);
  if (st.slayerTask && st.slayerRemaining > 0 && !forceReroll) {
    const existing =
      VANNAKA_SLAYER_TASKS.find((t) => t.npcTypeId === st.slayerTask) ??
      VANNAKA_SLAYER_TASKS[0];
    world.addChat(
      player,
      `Your current Slayer assignment is ${st.slayerRemaining} ${existing.label} (${existing.hint}).`,
      'milestone'
    );
    return existing;
  }

  const eligible = VANNAKA_SLAYER_TASKS.filter((t) => player.combatLevel >= t.minCombat);
  const pool = eligible.length > 0 ? eligible : VANNAKA_SLAYER_TASKS.slice(0, 3);
  const picked = pool[Math.floor(Math.random() * pool.length)];
  const qty = picked.minQty + Math.floor(Math.random() * (picked.maxQty - picked.minQty + 1));

  st.slayerTask = picked.npcTypeId;
  st.slayerRemaining = qty;
  world.addChat(
    player,
    `Vannaka assigns you to slay ${qty} ${picked.label}! Location: ${picked.hint}.`,
    'milestone'
  );
  return picked;
}

export function reportSlayerTaskStatus(world: WorldHost, player: ServerPlayer): void {
  const st = getPlayerSlayerState(player.id);
  if (st.slayerTask && st.slayerRemaining > 0) {
    const def = VANNAKA_SLAYER_TASKS.find((t) => t.npcTypeId === st.slayerTask);
    world.addChat(
      player,
      `Slayer Task: ${st.slayerRemaining} ${def?.label ?? st.slayerTask} remaining | Slayer Points: ${st.slayerPoints} | Tasks Done: ${st.tasksCompleted}.`,
      'milestone'
    );
  } else {
    world.addChat(
      player,
      `You have no active Slayer task! Speak with Vannaka in the Slayer Tower or Edgeville Dungeon. (Slayer Points: ${st.slayerPoints})`
    );
  }
}

/**
 * Authentic +15% accuracy & damage multiplier when fighting your active Slayer task
 * while wearing a `slayer_helmet` or `black_mask`!
 */
export function getSlayerDamageMultiplier(
  player: ServerPlayer,
  npc: ServerNpc
): number {
  const headId = player.equipment.head?.itemId;
  if (headId !== 'slayer_helmet' && headId !== 'black_mask') return 1.0;
  const st = playerSlayerState.get(player.id);
  if (!st || !st.slayerTask || st.slayerRemaining <= 0) return 1.0;
  if (npc.typeId === st.slayerTask) {
    return 1.15;
  }
  return 1.0;
}

/**
 * Call from `quests.ts:onNpcKilled(world, killer, npc)` to progress Slayer tasks & celebrate Jad / Graardor kills!
 */
export function onWave6NpcKilled(
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
): boolean {
  let handled = false;

  // 1. TzTok-Jad Victory Celebration!
  if (npc.typeId === 'tztok_jad') {
    pendingJadAttacks.delete(npc.id);
    world.sendSfx(killer, 'slayer_task_complete', npc.x, npc.z);
    world.broadcastGlobal(
      `${killer.displayName} conquered TzTok-Jad (Level 702) in the TzHaar Fight Cave and claimed a Fire Cape!`,
      'milestone'
    );
    world.addChat(
      killer,
      'You have defeated TzTok-Jad! Claim your Fire cape & Tokkul from the volcanic floor!',
      'milestone'
    );
    handled = true;
  }

  // 2. General Graardor Victory Celebration!
  if (npc.typeId === 'general_graardor') {
    world.sendSfx(killer, 'quest_complete', npc.x, npc.z);
    world.broadcastGlobal(
      `${killer.displayName} vanquished General Graardor (Level 624) inside the God Wars Dungeon!`,
      'milestone'
    );
    handled = true;
  }

  // 3. Slayer Task Progression (works for ALL Slayer targets!)
  const st = playerSlayerState.get(killer.id);
  if (st && st.slayerTask === npc.typeId && st.slayerRemaining > 0) {
    const taskDef = VANNAKA_SLAYER_TASKS.find((t) => t.npcTypeId === npc.typeId);
    const xp = taskDef?.xpPerKill ?? Math.max(25, npc.maxHp);
    world.grantXp(killer, 'slayer', xp);
    st.slayerRemaining -= 1;

    if (st.slayerRemaining <= 0) {
      st.slayerTask = null;
      st.tasksCompleted += 1;
      const bonusPts = st.tasksCompleted % 5 === 0 ? 50 : 15;
      st.slayerPoints += bonusPts;
      world.grantXp(killer, 'slayer', 2500);
      world.sendSkills(killer);
      world.sendSfx(killer, 'slayer_task_complete', killer.x, killer.z);
      world.addChat(
        killer,
        `You have completed your Slayer assignment! (+2,500 bonus Slayer XP, +${bonusPts} Slayer Points -> Total: ${st.slayerPoints} pts). Return to Vannaka for a new task!`,
        'milestone'
      );
    } else {
      world.sendSkills(killer);
      if (st.slayerRemaining % 5 === 0 || st.slayerRemaining <= 3) {
        world.addChat(
          killer,
          `Slayer task progress: ${st.slayerRemaining} ${taskDef?.label ?? npc.archetype.name} left to slay.`
        );
      }
    }
    handled = true;
  }

  return handled;
}

// ============================================================================
// 4. GOD WARS ALTAR, GODSWORD FORGING, WHIP VINE, BOW STRINGING & HERBLORE
// ============================================================================
const godwarsAltarReadyTick = new Map<number, number>();

export function handleWave6ObjectInteract(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  action?: string
): boolean {
  const tag = obj.questTag ?? '';

  // 1. God Wars Dungeon Altar — Pray-at (10-min full HP & Prayer +2 restore) or Teleport out!
  if (
    obj.category === 'godsword_altar' ||
    obj.modelId === 'godwars_altar' ||
    tag === 'godwars_altar' ||
    obj.name.toLowerCase().includes('bandos altar') ||
    obj.name.toLowerCase().includes('god wars altar')
  ) {
    if (action === 'Teleport') {
      const exit = getWave6Portal('godWarsDungeon', 'surfaceIceMountainExit') ?? {
        plane: 0 as Plane,
        x: 232,
        z: 516,
      };
      world.playPlayerAnim(player, 'teleport_cast', 3);
      world.teleportPlayer(player, exit.plane, exit.x, exit.z);
      world.sendSfx(player, 'teleport', exit.x, exit.z);
      world.addChat(player, 'The Bandos Altar teleports you safely back atop Ice Mountain!', 'milestone');
      return true;
    }
    const readyAt = godwarsAltarReadyTick.get(player.id) ?? 0;
    if (world.tick < readyAt) {
      const secsLeft = Math.ceil(((readyAt - world.tick) * 600) / 1000);
      world.addChat(
        player,
        `The God Wars Altar needs ${secsLeft} more seconds to recharge before restoring you again.`
      );
      return true;
    }
    godwarsAltarReadyTick.set(player.id, world.tick + 1000);
    const maxHp = player.skills.hitpoints.level;
    const maxPray = player.skills.prayer.level;
    player.currentHp = maxHp;
    player.skills.hitpoints.boostedLevel = maxHp;
    player.currentPrayer = maxPray + 2;
    player.skills.prayer.boostedLevel = player.currentPrayer;
    player.dirty = true;
    world.playPlayerAnim(player, 'pray', 2);
    world.sendSfx(player, 'pray_altar', obj.x, obj.z);
    world.sendSkills(player);
    world.sendPrayers(player);
    world.addChat(
      player,
      'You kneel before the God Wars Altar! Your Hitpoints and Prayer are fully restored (+2 Prayer boost)!',
      'milestone'
    );
    return true;
  }

  // 2. TzHaar Lava Vent inspect (NEVER hijack Fight Cave entrance/exit portals!)
  if (
    !obj.transition &&
    tag !== 'tzhaar_fight_cave_entrance' &&
    tag !== 'tzhaar_fight_cave_exit' &&
    (obj.category === 'tzhaar_vent' || obj.modelId === 'tzhaar_lava_vent')
  ) {
    world.addChat(
      player,
      'Superheated obsidian magma surges from the vent. Stay sharp — TzTok-Jad telegraphs every Ranged stomp and Magic fireball!'
    );
    return true;
  }

  // 3. Slayer Chain Pillar inspect
  if (obj.category === 'slayer_pillar' || obj.modelId === 'slayer_chain_pillar') {
    reportSlayerTaskStatus(world, player);
    return true;
  }

  return false;
}

const HILT_TO_GODSWORD: Record<string, { outputId: string; name: string }> = {
  armadyl_hilt: { outputId: 'armadyl_godsword', name: 'Armadyl godsword' },
  bandos_hilt: { outputId: 'bandos_godsword', name: 'Bandos godsword' },
  saradomin_hilt: { outputId: 'saradomin_godsword', name: 'Saradomin godsword' },
  zamorak_hilt: { outputId: 'zamorak_godsword', name: 'Zamorak godsword' },
};

export function handleWave6ItemOnItem(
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

  // 1. Godsword Forging: <God Hilt> + godsword_blade -> Legendary Godsword!
  for (const [hiltId, out] of Object.entries(HILT_TO_GODSWORD)) {
    if (pair(hiltId, 'godsword_blade')) {
      world.removeItem(player, hiltId, 1, { noted: false });
      world.removeItem(player, 'godsword_blade', 1, { noted: false });
      giveItemSafe(world, player, out.outputId, 1);
      world.grantXp(player, 'smithing', 1500);
      world.sendSkills(player);
      world.playPlayerAnim(player, 'smith', 3);
      world.sendSfx(player, 'quest_complete', player.x, player.z);
      world.addChat(
        player,
        `You lock the hilt onto the Godsword blade — forging the legendary ${out.name}! (+1,500 Smithing XP)`,
        'milestone'
      );
      return true;
    }
  }

  // 2. Whip Vine + Abyssal Whip -> Abyssal Tentacle!
  if (pair('whip_vine', 'abyssal_whip')) {
    world.removeItem(player, 'whip_vine', 1, { noted: false });
    world.removeItem(player, 'abyssal_whip', 1, { noted: false });
    giveItemSafe(world, player, 'abyssal_tentacle', 1);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'quest_complete', player.x, player.z);
    world.addChat(
      player,
      'You entwine the venomous Whip vine around your Abyssal whip, creating a lethal Abyssal tentacle!',
      'milestone'
    );
    return true;
  }

  // 3. Fletching: Bow String + Unstrung Bow -> Strung Bow!
  for (const r of WAVE6_BOW_STRINGING_RECIPES) {
    if (pair('bow_string', r.unstrungId)) {
      const fletchLvl = player.skills.fletching.level;
      if (fletchLvl < r.reqLevel) {
        world.addChat(player, `You need Level ${r.reqLevel} Fletching to string that bow.`);
        return true;
      }
      world.removeItem(player, 'bow_string', 1, { noted: false });
      world.removeItem(player, r.unstrungId, 1, { noted: false });
      giveItemSafe(world, player, r.outputId, 1);
      world.grantXp(player, 'fletching', r.xp);
      world.sendSkills(player);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.sendSfx(player, 'fletch_cut', player.x, player.z);
      world.addChat(
        player,
        `You string the ${getItem(r.outputId)?.name ?? r.outputId}! (+${r.xp} Fletching XP)`
      );
      return true;
    }
  }

  // 4. Wave 6 Herblore Brewing (Super Attack/Strength/Defence, Prayer & Antifire Potions -> real Herblore XP!)
  for (const h of WAVE6_HERBLORE_RECIPES) {
    if (pair(h.herbId, h.secondaryId)) {
      if (world.countItem(player, 'vial_of_water', { includeNoted: false }) < 1) {
        world.addChat(player, `You need a Vial of water in your inventory to brew ${h.label}!`);
        return true;
      }
      world.removeItem(player, h.herbId, 1, { noted: false });
      world.removeItem(player, h.secondaryId, 1, { noted: false });
      world.removeItem(player, 'vial_of_water', 1, { noted: false });
      giveItemSafe(world, player, h.outputId, 1);
      world.grantXp(player, 'herblore', h.xp);
      world.sendSkills(player);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.sendSfx(player, 'water_fill', player.x, player.z);
      world.addChat(
        player,
        `You brew a potent ${h.label}! (+${h.xp} Herblore XP)`,
        'milestone'
      );
      return true;
    }
  }

  return false;
}

/**
 * Call on clicking/checking Enchanted Gem in inventory.
 */
export function handleEnchantedGemCheck(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  reportSlayerTaskStatus(world, player);
  return true;
}

// ============================================================================
// 5. WAVE 6 NPC DIALOGUES (`vannaka` Slayer Master & `tzhaar_shopkeeper` Fight Cave)
// ============================================================================
export function buildWave6NpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): ActiveDialogueStep[] | null {
  if (npc.typeId === 'vannaka') {
    const st = getPlayerSlayerState(player.id);
    const activeDef = st.slayerTask
      ? VANNAKA_SLAYER_TASKS.find((t) => t.npcTypeId === st.slayerTask)
      : undefined;
    const statusLine = activeDef
      ? `Current assignment: ${st.slayerRemaining} ${activeDef.label} (${activeDef.hint}). Slayer Points: ${st.slayerPoints}.`
      : `You have no active Slayer task yet! Slayer Points: ${st.slayerPoints}.`;

    return [
      npcStep(
        npc,
        [
          'Greetings, warrior! I am Vannaka, Master of Slayer.',
          statusLine,
        ],
        {
          options: [
            {
              id: 'assign',
              label: activeDef
                ? 'Remind me of my Slayer task!'
                : 'Give me a new Slayer assignment!',
            },
            { id: 'reroll', label: 'Cancel & assign me a different Slayer task!' },
            { id: 'shop', label: 'Open Slayer Rewards & Equipment Shop!' },
            { id: 'leave', label: 'Farewell.' },
          ],
          onOption: (opt) => {
            world.sendDialogue(player, null);
            if (opt === 'assign') {
              assignVannakaSlayerTask(world, player, false);
            } else if (opt === 'reroll') {
              assignVannakaSlayerTask(world, player, true);
            } else if (opt === 'shop') {
              openShop(world, player, 'slayer_rewards_shop');
            }
          },
        }
      ),
    ];
  }

  if (npc.typeId === 'tzhaar_shopkeeper') {
    return [
      npcStep(
        npc,
        [
          'JalYt! Welcome to the molten heart of the TzHaar Fight Cave!',
          'Defeat TzTok-Jad (Level 702) right ahead to earn the legendary Fire Cape & Tokkul! Watch his telegraphs: front-leg slam = Protect from Missiles, fiery rear-up = Protect from Magic!',
        ],
        {
          options: [
            { id: 'shop', label: 'Browse the TzHaar Obsidian Armoury & Boss Supplies!' },
            { id: 'jad_info', label: 'Challenge TzTok-Jad right now!' },
            { id: 'leave', label: 'I am ready to fight!' },
          ],
          onOption: (opt) => {
            world.sendDialogue(player, null);
            if (opt === 'shop') {
              openShop(world, player, 'tzhaar_obsidian_shop');
            } else if (opt === 'jad_info') {
              const arena = getWave6Portal('tzhaarFightCave', 'bossPos') ?? getWave6Portal('tzhaarFightCave', 'entry');
              if (arena) {
                world.addChat(
                  player,
                  'TzTok-Jad awaits in the volcanic center! Keep Protect from Missiles & Magic hotkeys ready!',
                  'milestone'
                );
              }
            }
          },
        }
      ),
    ];
  }

  return null;
}
