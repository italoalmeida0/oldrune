// Authentic 2007 OSRS Standard Spellbook (All 32 Classic F2P Spells Lvl 1-85):
// Combat Strikes/Bolts/Blasts, Confuse/Weaken/Curse, Bind (0 max) & Snare (16t),
// Tele Block (Lvl 85: 5m / 2m30s w/ Protect Magic), Telekinetic Grab (Lvl 33),
// Bones to Bananas (Lvl 15), Lvl-1..4 Jewellery Enchanting, Crumble Undead (manual-only),
// Low/High Alchemy, Superheat Item, Home & City Teleports, PvP Magic & Splashing.

import {
  HitsplatKind,
  INVENTORY_SIZE,
  LUMBRIDGE_SPAWN,
  ProjectileKind,
  getWildernessLevel,
  type ItemStack,
  type ProjectileKindCode,
} from '../../shared/types.js';
import { calcHitChance, type SkillId } from '../../shared/skills.js';
import {
  SPELLS_BY_ID,
  STAFF_INFINITE_RUNE,
  type RuneCost,
  type SpellDef,
  type SpellId,
} from '../../shared/spells.js';
import {
  ITEMS_BY_ID,
  SMELTING_RECIPES,
  type SmeltingRecipe,
} from '../../shared/items.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { ServerNpc, ServerPlayer, WorldHost } from '../types.js';
import {
  getCachedEquipmentBonuses,
  getCachedPrayerMultipliers,
} from './perfCache.js';
import {
  MAX_COMBAT_PACKET_DIST,
  distToNpcFootprint,
  getInventoryStackHeadroom,
  isValidPositiveInt32,
  isValidSlot,
} from './security.js';
import { applyProtectionPrayerDamage } from './prayer.js';
import { onBonusNpcDamaged } from './bonus_expansion.js';
import { getSlayerDamageMultiplier } from './wave6_endgame.js';
import {
  applyPvpBind,
  applyTeleBlock,
  applyWildernessSkullIfAggressor,
  canBindPlayer,
  canCastTeleblockOn,
  canPlayerEngageNpcCombat,
  canPlayerEngagePlayerCombat,
  isPlayerTeleblocked,
  recordNpcAttackedBy,
  recordPlayerAttackedBy,
  recordPlayerPvpDamage,
} from './wilderness.js';
import {
  calcPlayerDefenceRoll,
  canAttackPlayerInWilderness,
  startPlayerDeath,
} from './combat.js';
import { getGlobalMinBaseShopPrice } from './shops.js';

// ============================================================================
// EXTENDED F2P SPELL CATALOG (ALL 32 AUTHENTIC OSRS F2P SPELLS!)
// ============================================================================

export type ExtendedSpellKind =
  | 'combat'
  | 'curse'
  | 'bind'
  | 'teleblock'
  | 'telegrab'
  | 'bones_to_bananas'
  | 'enchant'
  | 'teleport'
  | 'alchemy'
  | 'superheat';

export interface ResolvedSpellDef {
  id: string;
  name: string;
  level: number;
  runes: readonly RuneCost[];
  baseXp: number;
  maxHit: number;
  castTicks: number;
  kind: ExtendedSpellKind;
  autocastable: boolean;
  undeadOnly?: boolean;
  projectileKind?: ProjectileKindCode;
  teleportDest?: { x: number; z: number; plane: 0 | 1 | 2 };
  alchemyFactor?: number;
  curseStat?: 'attack' | 'strength' | 'defence';
  bindTicks?: number;
  enchantTier?: 1 | 2 | 3 | 4;
}

const EXTRA_F2P_SPELLS: Record<string, ResolvedSpellDef> = {
  // Blast Tier (Lvl 41-59)
  wind_blast: {
    id: 'wind_blast',
    name: 'Wind Blast',
    level: 41,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 25.5,
    maxHit: 13,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WIND_BLAST,
  },
  water_blast: {
    id: 'water_blast',
    name: 'Water Blast',
    level: 47,
    runes: [
      { itemId: 'water_rune', qty: 3 },
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 28.5,
    maxHit: 14,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.WATER_BLAST,
  },
  earth_blast: {
    id: 'earth_blast',
    name: 'Earth Blast',
    level: 53,
    runes: [
      { itemId: 'earth_rune', qty: 4 },
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 31.5,
    maxHit: 15,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.EARTH_BLAST,
  },
  fire_blast: {
    id: 'fire_blast',
    name: 'Fire Blast',
    level: 59,
    runes: [
      { itemId: 'fire_rune', qty: 5 },
      { itemId: 'air_rune', qty: 4 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 34.5,
    maxHit: 16,
    castTicks: 5,
    kind: 'combat',
    autocastable: true,
    projectileKind: ProjectileKind.FIRE_BLAST,
  },
  // Utility & Crowd Control
  curse: {
    id: 'curse',
    name: 'Curse',
    level: 19,
    runes: [
      { itemId: 'water_rune', qty: 2 },
      { itemId: 'earth_rune', qty: 3 },
      { itemId: 'body_rune', qty: 1 },
    ],
    baseXp: 29.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'curse',
    autocastable: false,
    curseStat: 'defence',
    projectileKind: ProjectileKind.CURSE,
  },
  snare: {
    id: 'snare',
    name: 'Snare',
    level: 50,
    runes: [
      { itemId: 'earth_rune', qty: 4 },
      { itemId: 'water_rune', qty: 4 },
      { itemId: 'nature_rune', qty: 3 },
    ],
    baseXp: 60.0,
    maxHit: 2,
    castTicks: 5,
    kind: 'bind',
    autocastable: false,
    bindTicks: 16,
    projectileKind: ProjectileKind.SNARE,
  },
  tele_block: {
    id: 'tele_block',
    name: 'Tele Block',
    level: 85,
    runes: [
      { itemId: 'law_rune', qty: 1 },
      { itemId: 'chaos_rune', qty: 1 },
      { itemId: 'death_rune', qty: 1 },
    ],
    baseXp: 84.0,
    maxHit: 0,
    castTicks: 5,
    kind: 'teleblock',
    autocastable: false,
    projectileKind: ProjectileKind.TELE_BLOCK,
  },
  telekinetic_grab: {
    id: 'telekinetic_grab',
    name: 'Telekinetic Grab',
    level: 33,
    runes: [
      { itemId: 'air_rune', qty: 1 },
      { itemId: 'law_rune', qty: 1 },
    ],
    baseXp: 43.0,
    maxHit: 0,
    castTicks: 4,
    kind: 'telegrab',
    autocastable: false,
    projectileKind: ProjectileKind.TELEGRAB,
  },
  bones_to_bananas: {
    id: 'bones_to_bananas',
    name: 'Bones to Bananas',
    level: 15,
    runes: [
      { itemId: 'earth_rune', qty: 2 },
      { itemId: 'water_rune', qty: 2 },
      { itemId: 'nature_rune', qty: 1 },
    ],
    baseXp: 25.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'bones_to_bananas',
    autocastable: false,
  },
  // Jewellery Enchanting (Lvl-1..4)
  lvl1_enchant: {
    id: 'lvl1_enchant',
    name: 'Lvl-1 Enchant',
    level: 7,
    runes: [
      { itemId: 'water_rune', qty: 1 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 17.5,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 1,
  },
  lvl2_enchant: {
    id: 'lvl2_enchant',
    name: 'Lvl-2 Enchant',
    level: 27,
    runes: [
      { itemId: 'air_rune', qty: 3 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 37.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 2,
  },
  lvl3_enchant: {
    id: 'lvl3_enchant',
    name: 'Lvl-3 Enchant',
    level: 49,
    runes: [
      { itemId: 'fire_rune', qty: 5 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 59.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 3,
  },
  lvl4_enchant: {
    id: 'lvl4_enchant',
    name: 'Lvl-4 Enchant',
    level: 57,
    runes: [
      { itemId: 'earth_rune', qty: 10 },
      { itemId: 'cosmic_rune', qty: 1 },
    ],
    baseXp: 67.0,
    maxHit: 0,
    castTicks: 3,
    kind: 'enchant',
    autocastable: false,
    enchantTier: 4,
  },
};

const ENCHANT_MAP: Record<1 | 2 | 3 | 4, Record<string, string>> = {
  1: {
    sapphire_amulet: 'amulet_of_magic',
    sapphire_ring: 'ring_of_recoil',
  },
  2: {
    emerald_amulet: 'amulet_of_defence',
    emerald_ring: 'ring_of_dueling',
  },
  3: {
    ruby_amulet: 'amulet_of_strength',
    ruby_ring: 'ring_of_forging',
  },
  4: {
    diamond_amulet: 'amulet_of_power',
    diamond_ring: 'ring_of_life',
  },
};

// Authentic OSRS alchemy value corrections (prevents 2x gold inflation even before shared/items.ts updates!)
const AUTHENTIC_ALCH_BASE_VALUE: Record<string, number> = {
  rune_platebody: 65_000, // High Alch = 39,000 gp (NOT 76,800!)
  rune_pickaxe: 32_000, // High Alch = 19,200 gp
  rune_chainbody: 50_000, // High Alch = 30,000 gp
  hill_giant_club: 50_000, // High Alch = 30,000 gp
  bronze_pickaxe: 1,
  iron_pickaxe: 140,
  steel_pickaxe: 500,
  mithril_pickaxe: 1_300,
  adamant_pickaxe: 3_200,
  silk: 3, // Matches Al Kharid Silk Trader (3 gp) — blocks buy->alch arbitrage!
  jug_of_wine: 1, // Matches Fortunato's Fine Wine (1 gp) — blocks buy->alch arbitrage!
};

const SPELL_ID_ALIAS: Record<string, string> = {
  lvl1_enchant: 'enchant_lvl1',
  lvl2_enchant: 'enchant_lvl2',
  lvl3_enchant: 'enchant_lvl3',
  lvl4_enchant: 'enchant_lvl4',
};

export function resolveSpellDef(spellId: string): ResolvedSpellDef | undefined {
  const canonicalId = SPELL_ID_ALIAS[spellId] ?? spellId;
  const base = (SPELLS_BY_ID as Record<string, SpellDef | undefined>)[canonicalId];
  if (base) {
    // Enforce authentic OSRS rules on Bind (0 max hit!) & Crumble Undead (NOT autocastable on normal staves!)
    const maxHit = base.id === 'bind' ? 0 : base.maxHit;
    const autocastable = base.id === 'crumble_undead' ? false : base.autocastable;
    return {
      ...base,
      maxHit,
      autocastable,
      kind: base.kind as ExtendedSpellKind,
    };
  }
  return EXTRA_F2P_SPELLS[spellId] ?? EXTRA_F2P_SPELLS[canonicalId];
}

const SMELTING_BY_ID = new Map<string, SmeltingRecipe>(
  SMELTING_RECIPES.map((r) => [r.id, r])
);
const SMELTING_BY_PRIMARY_ORE = new Map<string, SmeltingRecipe>();
for (const r of SMELTING_RECIPES) {
  for (const inp of r.inputs) {
    if (!SMELTING_BY_PRIMARY_ORE.has(inp.itemId)) {
      SMELTING_BY_PRIMARY_ORE.set(inp.itemId, r);
    }
  }
}

// Track bind immunity ticks per NPC (5 ticks after Bind/Snare expires)
const npcBindImmunityUntil = new Map<number, number>();

// Track last player combat style used against each NPC for Tutorial Island / kill attribution
const npcLastHitStyle = new Map<number, 'melee' | 'ranged' | 'magic'>();

export function setNpcLastHitStyle(
  npcId: number,
  style: 'melee' | 'ranged' | 'magic'
): void {
  npcLastHitStyle.set(npcId, style);
}

export function getNpcLastHitStyle(
  npcId: number
): 'melee' | 'ranged' | 'magic' | undefined {
  return npcLastHitStyle.get(npcId);
}

export function clearNpcMagicState(npcId: number): void {
  npcBindImmunityUntil.delete(npcId);
  npcLastHitStyle.delete(npcId);
}

// Home teleport cooldown: 5 minutes (scaled smoothly for live playtesting)
const HOME_TP_COOLDOWN_MS = 5 * 60 * 1000;

const EXTRA_STAFF_INFINITE_RUNE: Record<string, string> = {
  air_battlestaff: 'air_rune',
  water_battlestaff: 'water_rune',
  earth_battlestaff: 'earth_rune',
  fire_battlestaff: 'fire_rune',
};

function getFreeRuneForWeapon(weaponId: string | undefined): string | undefined {
  if (!weaponId) return undefined;
  // Authentic OSRS: Bryophyta's staff NEVER supplies infinite Nature runes (only 1/15 save chance!)
  if (weaponId === 'bryophytas_staff') return undefined;
  return STAFF_INFINITE_RUNE[weaponId] ?? EXTRA_STAFF_INFINITE_RUNE[weaponId];
}

function hasRunesForResolvedSpell(
  inventory: readonly (ItemStack | null)[],
  weaponId: string | undefined,
  spell: ResolvedSpellDef
): boolean {
  const freeRune = getFreeRuneForWeapon(weaponId);
  for (const cost of spell.runes) {
    if (cost.itemId === freeRune) continue;
    let have = 0;
    for (const slot of inventory) {
      if (slot && !slot.noted && slot.itemId === cost.itemId) have += slot.qty;
    }
    if (have < cost.qty) return false;
  }
  return true;
}

function consumeRunesForSpell(
  world: WorldHost,
  player: ServerPlayer,
  spell: ResolvedSpellDef
): boolean {
  const rawWeaponId = player.equipment.weapon?.itemId;
  if (!hasRunesForResolvedSpell(player.inventory, rawWeaponId, spell)) {
    world.addChat(player, `You do not have enough runes to cast ${spell.name}.`);
    return false;
  }
  const freeRune = getFreeRuneForWeapon(rawWeaponId);
  let savedNature = false;
  let removedAny = false;
  for (const c of spell.runes) {
    if (c.itemId === freeRune) continue;
    if (
      c.itemId === 'nature_rune' &&
      rawWeaponId === 'bryophytas_staff' &&
      Math.random() < 1 / 15
    ) {
      savedNature = true;
      continue;
    }
    world.removeItem(player, c.itemId, c.qty, { noted: false });
    removedAny = true;
  }
  if (savedNature) {
    world.addChat(
      player,
      "Bryophyta's staff preserves your Nature rune!",
      'game'
    );
  }
  if (removedAny) {
    world.sendInventory(player);
  }
  return true;
}

export function getClosestNpcTile(
  px: number,
  pz: number,
  npc: ServerNpc
): { x: number; z: number } {
  const size = npc.archetype.size;
  const minX = npc.x;
  const maxX = npc.x + size - 1;
  const minZ = npc.z - size + 1;
  const maxZ = npc.z;
  return {
    x: Math.max(minX, Math.min(maxX, px)),
    z: Math.max(minZ, Math.min(maxZ, pz)),
  };
}

// ============================================================================
// PLAYER-VS-NPC COMBAT / CURSE / BIND SPELL EXECUTION
// ============================================================================

export function castCombatSpellOnNpc(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  spellId: SpellId | string
): boolean {
  const spell = resolveSpellDef(spellId);
  if (!spell) return false;
  if (
    spell.kind !== 'combat' &&
    spell.kind !== 'curse' &&
    spell.kind !== 'bind'
  ) {
    return false;
  }

  if (player.dead || npc.dead || player.plane !== npc.plane) return false;
  if (npc.archetype.combatLevel <= 0) {
    world.addChat(player, `You cannot attack ${npc.archetype.name}.`);
    return false;
  }

  // Enforce Single-Way vs Multi-Combat zones!
  const zoneCheck = canPlayerEngageNpcCombat(world, player, npc);
  if (!zoneCheck.allowed) {
    if (zoneCheck.reason) world.addChat(player, zoneCheck.reason);
    player.combatTargetKind = null;
    player.combatTargetId = null;
    player.manualCastSpell = null;
    return false;
  }

  const magicLvl = player.skills.magic.boostedLevel;
  if (magicLvl < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    player.autocastSpell = null;
    player.manualCastSpell = null;
    return false;
  }

  if (spell.undeadOnly && !npc.archetype.undead) {
    world.addChat(player, 'This spell only affects undead creatures.');
    player.manualCastSpell = null;
    return false;
  }

  // Non-stacking curse check (Confuse = Atk, Weaken = Str, Curse = Def)
  if (spell.kind === 'curse') {
    if (spell.curseStat === 'attack' && npc.currentAttack < npc.archetype.attack) {
      world.addChat(player, 'Your foe is already weakened by Confuse.');
      player.manualCastSpell = null;
      return false;
    }
    if (spell.curseStat === 'strength' && npc.currentStrength < npc.archetype.strength) {
      world.addChat(player, 'Your foe is already weakened by Weaken.');
      player.manualCastSpell = null;
      return false;
    }
    if (spell.curseStat === 'defence' && npc.currentDefence < npc.archetype.defence) {
      world.addChat(player, 'Your foe is already weakened by Curse.');
      player.manualCastSpell = null;
      return false;
    }
  }

  // Bind / Snare immunity check
  if (spell.kind === 'bind') {
    const immuneUntil = npcBindImmunityUntil.get(npc.id) ?? 0;
    if (world.tick < npc.bindUntilTick || world.tick < immuneUntil) {
      world.addChat(player, 'Your target is already held or immune to binding spells.');
      player.manualCastSpell = null;
      return false;
    }
  }

  const closest = getClosestNpcTile(player.x, player.z, npc);
  const dist = Math.max(Math.abs(player.x - closest.x), Math.abs(player.z - closest.z));
  if (dist > 10 || !world.hasLineOfSight(player.plane, player.x, player.z, closest.x, closest.z)) {
    return false;
  }

  if (!consumeRunesForSpell(world, player, spell)) {
    player.autocastSpell = null;
    player.manualCastSpell = null;
    return false;
  }

  recordNpcAttackedBy(world, npc.id, player.id);

  // Face target & animate cast
  world.faceTile(player, closest.x, closest.z);
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.broadcastSfx(player.plane, player.x, player.z, 'magic_cast', 16);

  // Exact OSRS Magic Accuracy vs NPC Magic Defence Roll (100% NPC Magic level)
  const bonuses = getCachedEquipmentBonuses(player);
  const prayerMult = getCachedPrayerMultipliers(player.activePrayers);
  const effectiveMagicAtk = Math.floor(magicLvl * prayerMult.mag) + 9;
  let attackRoll = effectiveMagicAtk * (bonuses.magicAtk + 64);
  if (spell.id === 'crumble_undead') {
    attackRoll = Math.floor(attackRoll * 1.25);
  }
  const npcMagDefRoll =
    (npc.archetype.magic + 9) * (npc.archetype.magicDef + 64);

  const hitChance = attackRoll <= 0 ? 0 : calcHitChance(attackRoll, npcMagDefRoll);
  const splashed = attackRoll <= 0 || Math.random() >= hitChance;

  const impactDelay = 1 + Math.floor((1 + dist) / 3);
  const impactTick = world.tick + impactDelay;

  world.queueProjectile({
    srcX: player.x,
    srcZ: player.z,
    dstX: closest.x,
    dstZ: closest.z,
    plane: player.plane,
    kind: spell.projectileKind ?? ProjectileKind.WIND_STRIKE,
    ticks: impactDelay,
  });

  if (spell.id === 'wind_strike') {
    world.notifyTutorialEvent(player, { kind: 'wind_strike_cast' });
  }

  setNpcLastHitStyle(npc.id, 'magic');

  if (splashed) {
    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: player.id,
      targetKind: 'npc',
      targetId: npc.id,
      plane: player.plane,
      style: 'magic',
      damage: 0,
      hitType: HitsplatKind.MISS,
      splashed: true,
      spellId: spell.id as SpellId,
      xpAwards: [{ skill: 'magic', xp: spell.baseXp }],
      onLand: () => {
        if (!npc.dead) {
          world.queueProjectile({
            srcX: npc.x,
            srcZ: npc.z,
            dstX: npc.x,
            dstZ: npc.z,
            plane: npc.plane,
            kind: ProjectileKind.SPLASH,
            ticks: 1,
          });
          world.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_splash', 16);
        }
      },
    });
  } else if (spell.kind === 'curse') {
    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: player.id,
      targetKind: 'npc',
      targetId: npc.id,
      plane: player.plane,
      style: 'magic',
      damage: 0,
      hitType: HitsplatKind.MISS,
      spellId: spell.id as SpellId,
      xpAwards: [{ skill: 'magic', xp: spell.baseXp }],
      onLand: () => {
        if (npc.dead) return;
        if (spell.curseStat === 'attack') {
          const drain = Math.max(1, Math.floor(npc.archetype.attack * 0.05));
          npc.currentAttack = Math.max(1, npc.archetype.attack - drain);
          world.addChat(player, `You weaken ${npc.archetype.name}'s Attack!`);
        } else if (spell.curseStat === 'strength') {
          const drain = Math.max(1, Math.floor(npc.archetype.strength * 0.05));
          npc.currentStrength = Math.max(1, npc.archetype.strength - drain);
          world.addChat(player, `You weaken ${npc.archetype.name}'s Strength!`);
        } else if (spell.curseStat === 'defence') {
          const drain = Math.max(1, Math.floor(npc.archetype.defence * 0.05));
          npc.currentDefence = Math.max(1, npc.archetype.defence - drain);
          world.addChat(player, `You weaken ${npc.archetype.name}'s Defence!`);
        }
        world.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_hit', 16);
      },
    });
  } else {
    const slayerMult = getSlayerDamageMultiplier(player, npc);
    const maxHit = Math.floor(
      spell.maxHit * (1 + bonuses.magicDmgPct / 100) * slayerMult
    );
    let damage = maxHit > 0 ? Math.floor(Math.random() * (maxHit + 1)) : 0;

    let blockedByVampyre = false;
    if (
      npc.archetype.typeId === 'count_draynor' &&
      damage >= npc.hp &&
      (world.countItem(player, 'stake') < 1 ||
        world.countItem(player, 'hammer') < 1)
    ) {
      damage = Math.max(0, npc.hp - 1);
      blockedByVampyre = true;
    }

    const hitType =
      damage === 0
        ? HitsplatKind.MISS
        : damage === maxHit && maxHit >= 2
          ? HitsplatKind.MAX
          : HitsplatKind.DAMAGE;

    const xpAwards: { skill: SkillId; xp: number }[] = [];
    if (player.combatStyle === 'defensive_autocast') {
      xpAwards.push({ skill: 'magic', xp: spell.baseXp + (4 / 3) * damage });
      if (damage > 0) {
        xpAwards.push({ skill: 'defence', xp: 1.0 * damage });
        xpAwards.push({ skill: 'hitpoints', xp: (4 / 3) * damage });
      }
    } else {
      xpAwards.push({ skill: 'magic', xp: spell.baseXp + 2.0 * damage });
      if (damage > 0) {
        xpAwards.push({ skill: 'hitpoints', xp: (4 / 3) * damage });
      }
    }

    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: player.id,
      targetKind: 'npc',
      targetId: npc.id,
      plane: player.plane,
      style: 'magic',
      damage,
      hitType,
      spellId: spell.id as SpellId,
      xpAwards,
      onLand: () => {
        if (spell.kind === 'bind' && !npc.dead) {
          const bindEnd = world.tick + (spell.bindTicks ?? 8);
          npc.bindUntilTick = bindEnd;
          npcBindImmunityUntil.set(npc.id, bindEnd + 5);
          world.addChat(player, `${npc.archetype.name} is bound in place!`);
        }
        if (blockedByVampyre) {
          world.addChat(
            player,
            'Count Draynor recoils, but you need a Stake and Hammer to finish him!'
          );
        }
        if (damage > 0 && !npc.dead) {
          onBonusNpcDamaged(world, npc, player, damage);
        }
        world.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_hit', 16);
      },
    });
  }

  player.attackDelay = spell.castTicks;
  player.inCombatUntilTick = world.tick + 17;
  if (player.manualCastSpell === spellId) {
    player.manualCastSpell = null;
  }
  return true;
}

// ============================================================================
// WILDERNESS PLAYER-VS-PLAYER MAGIC (STRIKES/BOLTS/BLASTS, BIND/SNARE, TELE BLOCK!)
// ============================================================================

export function castCombatSpellOnPlayer(
  world: WorldHost,
  attacker: ServerPlayer,
  defender: ServerPlayer,
  spellId: SpellId | string
): boolean {
  const spell = resolveSpellDef(spellId);
  if (!spell) return false;
  if (
    spell.kind !== 'combat' &&
    spell.kind !== 'curse' &&
    spell.kind !== 'bind' &&
    spell.kind !== 'teleblock'
  ) {
    return false;
  }

  if (attacker.dead || defender.dead || attacker.plane !== defender.plane) {
    return false;
  }
  if (spell.undeadOnly) {
    world.addChat(attacker, 'This spell only affects undead creatures.');
    attacker.manualCastSpell = null;
    return false;
  }

  const wildyCheck = canAttackPlayerInWilderness(attacker, defender);
  if (!wildyCheck.allowed) {
    if (wildyCheck.reason) world.addChat(attacker, wildyCheck.reason);
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
    attacker.manualCastSpell = null;
    return false;
  }

  const zoneCheck = canPlayerEngagePlayerCombat(world, attacker, defender);
  if (!zoneCheck.allowed) {
    if (zoneCheck.reason) world.addChat(attacker, zoneCheck.reason);
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
    attacker.manualCastSpell = null;
    return false;
  }

  const magicLvl = attacker.skills.magic.boostedLevel;
  if (magicLvl < spell.level) {
    world.addChat(
      attacker,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    attacker.autocastSpell = null;
    attacker.manualCastSpell = null;
    return false;
  }

  if (spell.kind === 'teleblock') {
    const tbCheck = canCastTeleblockOn(world, defender);
    if (!tbCheck.ok) {
      if (tbCheck.reason) world.addChat(attacker, tbCheck.reason);
      attacker.manualCastSpell = null;
      return false;
    }
  }

  if (spell.kind === 'bind' && !canBindPlayer(world, defender)) {
    world.addChat(attacker, 'That player is already frozen or immune to binding spells.');
    attacker.manualCastSpell = null;
    return false;
  }

  const dist = Math.max(
    Math.abs(attacker.x - defender.x),
    Math.abs(attacker.z - defender.z)
  );
  if (
    dist > 10 ||
    !world.hasLineOfSight(attacker.plane, attacker.x, attacker.z, defender.x, defender.z)
  ) {
    return false;
  }

  if (!consumeRunesForSpell(world, attacker, spell)) {
    attacker.autocastSpell = null;
    attacker.manualCastSpell = null;
    return false;
  }

  // Apply PK Skull & Single-Way combat lock immediately on PvP cast!
  applyWildernessSkullIfAggressor(world, attacker, defender);
  recordPlayerAttackedBy(world, defender.id, 'player', attacker.id);

  world.faceTile(attacker, defender.x, defender.z);
  world.playPlayerAnim(attacker, 'attack_magic', 2);
  world.broadcastSfx(attacker.plane, attacker.x, attacker.z, 'magic_cast', 16);

  const bonuses = getCachedEquipmentBonuses(attacker);
  const prayerMult = getCachedPrayerMultipliers(attacker.activePrayers);
  const effectiveMagicAtk = Math.floor(magicLvl * prayerMult.mag) + 9;
  const attackRoll = effectiveMagicAtk * (bonuses.magicAtk + 64);
  const defRoll = calcPlayerDefenceRoll(defender, 'magic');

  const hitChance = attackRoll <= 0 ? 0 : calcHitChance(attackRoll, defRoll);
  const splashed = attackRoll <= 0 || Math.random() >= hitChance;

  const impactDelay = 1 + Math.floor((1 + dist) / 3);
  const impactTick = world.tick + impactDelay;

  world.queueProjectile({
    srcX: attacker.x,
    srcZ: attacker.z,
    dstX: defender.x,
    dstZ: defender.z,
    plane: attacker.plane,
    kind: spell.projectileKind ?? ProjectileKind.WIND_STRIKE,
    ticks: impactDelay,
  });

  const defenderProtMagic = getCachedPrayerMultipliers(defender.activePrayers).protectMagic;

  if (splashed) {
    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: attacker.id,
      targetKind: 'player',
      targetId: defender.id,
      plane: attacker.plane,
      style: 'magic',
      damage: 0,
      hitType: HitsplatKind.MISS,
      splashed: true,
      spellId: spell.id as SpellId,
      xpAwards: [{ skill: 'magic', xp: spell.baseXp }],
      onLand: () => {
        if (!defender.dead) {
          world.queueProjectile({
            srcX: defender.x,
            srcZ: defender.z,
            dstX: defender.x,
            dstZ: defender.z,
            plane: defender.plane,
            kind: ProjectileKind.SPLASH,
            ticks: 1,
          });
          world.broadcastSfx(defender.plane, defender.x, defender.z, 'magic_splash', 16);
        }
      },
    });
  } else if (spell.kind === 'teleblock') {
    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: attacker.id,
      targetKind: 'player',
      targetId: defender.id,
      plane: attacker.plane,
      style: 'magic',
      damage: 0,
      hitType: HitsplatKind.MISS,
      spellId: spell.id as SpellId,
      xpAwards: [{ skill: 'magic', xp: spell.baseXp }],
      onLand: () => {
        if (defender.dead) return;
        applyTeleBlock(world, defender, defenderProtMagic);
        world.addChat(attacker, `You have teleblocked ${defender.displayName}!`);
        world.broadcastSfx(defender.plane, defender.x, defender.z, 'magic_hit', 16);
      },
    });
  } else if (spell.kind === 'curse') {
    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: attacker.id,
      targetKind: 'player',
      targetId: defender.id,
      plane: attacker.plane,
      style: 'magic',
      damage: 0,
      hitType: HitsplatKind.MISS,
      spellId: spell.id as SpellId,
      xpAwards: [{ skill: 'magic', xp: spell.baseXp }],
      onLand: () => {
        if (defender.dead) return;
        const stat = spell.curseStat ?? 'attack';
        const st = defender.skills[stat];
        const minLvl = Math.max(1, Math.floor(st.level * 0.95));
        if (st.boostedLevel > minLvl) {
          st.boostedLevel = minLvl;
          world.sendSkills(defender);
          world.addChat(defender, `Your ${stat} has been weakened!`);
        }
        world.broadcastSfx(defender.plane, defender.x, defender.z, 'magic_hit', 16);
      },
    });
  } else {
    const maxHit = Math.floor(spell.maxHit * (1 + bonuses.magicDmgPct / 100));
    const rawDamage = maxHit > 0 ? Math.floor(Math.random() * (maxHit + 1)) : 0;
    const finalDamage = applyProtectionPrayerDamage(
      rawDamage,
      'magic',
      defender.activePrayers,
      true
    );

    const hitType =
      finalDamage === 0
        ? HitsplatKind.MISS
        : finalDamage === maxHit && maxHit >= 2
          ? HitsplatKind.MAX
          : HitsplatKind.DAMAGE;

    const xpAwards: { skill: SkillId; xp: number }[] = [];
    if (attacker.combatStyle === 'defensive_autocast') {
      xpAwards.push({ skill: 'magic', xp: spell.baseXp + (4 / 3) * finalDamage });
      if (finalDamage > 0) {
        xpAwards.push({ skill: 'defence', xp: 1.0 * finalDamage });
        xpAwards.push({ skill: 'hitpoints', xp: (4 / 3) * finalDamage });
      }
    } else {
      xpAwards.push({ skill: 'magic', xp: spell.baseXp + 2.0 * finalDamage });
      if (finalDamage > 0) {
        xpAwards.push({ skill: 'hitpoints', xp: (4 / 3) * finalDamage });
      }
    }

    world.scheduleProjectileImpact({
      impactTick,
      attackerKind: 'player',
      attackerId: attacker.id,
      targetKind: 'player',
      targetId: defender.id,
      plane: attacker.plane,
      style: 'magic',
      damage: finalDamage,
      hitType,
      spellId: spell.id as SpellId,
      xpAwards,
      onLand: () => {
        if (finalDamage > 0) {
          recordPlayerPvpDamage(world, defender.id, attacker.id, finalDamage);
        }
        recordPlayerAttackedBy(world, defender.id, 'player', attacker.id);
        defender.inCombatUntilTick = world.tick + 17;
        if (spell.kind === 'bind' && !defender.dead) {
          applyPvpBind(world, defender, spell.bindTicks ?? 8, defenderProtMagic);
        }
        world.broadcastSfx(defender.plane, defender.x, defender.z, 'magic_hit', 16);
        if (!defender.dead && defender.currentHp <= 0) {
          startPlayerDeath(world, defender, attacker.id);
        } else if (
          !defender.dead &&
          defender.autoRetaliate &&
          !defender.combatTargetId &&
          defender.path.length === 0 &&
          !attacker.dead
        ) {
          defender.combatTargetKind = 'player';
          defender.combatTargetId = attacker.id;
        }
      },
    });
  }

  attacker.attackDelay = spell.castTicks;
  attacker.inCombatUntilTick = world.tick + 17;
  defender.inCombatUntilTick = world.tick + 17;
  if (attacker.manualCastSpell === spellId) {
    attacker.manualCastSpell = null;
  }
  return true;
}

// ============================================================================
// UTILITY SPELLS: ALCHEMY, SUPERHEAT, ENCHANT, BONES TO BANANAS, TELEGRAB, TELEPORT
// ============================================================================

function handleAlchemySpell(
  world: WorldHost,
  player: ServerPlayer,
  spell: ResolvedSpellDef,
  slot: number
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot cast alchemy while in a trade.');
    return;
  }
  if (player.actionDelay > 0) return;

  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }

  if (!isValidSlot(slot, INVENTORY_SIZE)) return;
  const stack: ItemStack | null = player.inventory[slot];
  if (!stack) return;
  const itemDef = ITEMS_BY_ID[stack.itemId];
  if (!itemDef) return;

  if (itemDef.id === 'coins' || !itemDef.tradeable) {
    world.addChat(player, 'You cannot cast alchemy on this item.');
    return;
  }

  // Enforce authentic OSRS item base values AND cap by global minimum shop base price
  // so NO shop-bought item can ever turn a profit via High/Low Level Alchemy!
  const rawBaseValue = AUTHENTIC_ALCH_BASE_VALUE[itemDef.id] ?? itemDef.value;
  const shopMinBase = getGlobalMinBaseShopPrice(itemDef.id);
  const baseValue =
    shopMinBase !== undefined ? Math.min(rawBaseValue, shopMinBase) : rawBaseValue;
  const gpValue = Math.max(
    1,
    Math.floor(baseValue * (spell.alchemyFactor ?? 0.4))
  );
  const coinInfo = getInventoryStackHeadroom(player, 'coins', false);
  if (coinInfo.hasStack) {
    if (gpValue > coinInfo.headroom) {
      world.addChat(player, 'You cannot hold any more coins.');
      return;
    }
  } else if (world.freeInventorySlots(player) < 1 && stack.qty > 1) {
    world.addChat(player, 'You do not have enough inventory space for coins.');
    return;
  }

  if (!consumeRunesForSpell(world, player, spell)) return;

  world.removeItem(player, stack.itemId, 1, {
    slot,
    noted: Boolean(stack.noted),
  });
  world.giveItem(player, 'coins', gpValue);
  world.grantXp(player, 'magic', spell.baseXp);

  world.playPlayerAnim(player, 'attack_magic', 2);
  world.sendSfx(player, 'alchemy');
  world.addChat(
    player,
    `You turn the ${itemDef.name} into ${gpValue.toLocaleString()} coins.`
  );
  player.actionDelay = spell.castTicks;
  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
}

function findSuperheatRecipe(
  world: WorldHost,
  player: ServerPlayer,
  oreItemId: string
): SmeltingRecipe | null {
  if (oreItemId === 'copper_ore' || oreItemId === 'tin_ore') {
    return SMELTING_BY_ID.get('smelt_bronze') ?? null;
  }
  if (oreItemId === 'iron_ore') {
    if (
      player.skills.smithing.level >= 30 &&
      world.countItem(player, 'coal') >= 2
    ) {
      return SMELTING_BY_ID.get('smelt_steel') ?? null;
    }
    return SMELTING_BY_ID.get('smelt_iron') ?? null;
  }
  return SMELTING_BY_PRIMARY_ORE.get(oreItemId) ?? null;
}

function handleSuperheatSpell(
  world: WorldHost,
  player: ServerPlayer,
  spell: ResolvedSpellDef,
  slot: number
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot cast Superheat Item while in a trade.');
    return;
  }
  if (player.actionDelay > 0) return;

  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }

  if (!isValidSlot(slot, INVENTORY_SIZE)) return;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) {
    world.addChat(player, 'You can only cast Superheat Item on unnoted ores.');
    return;
  }

  const recipe = findSuperheatRecipe(world, player, stack.itemId);
  if (!recipe) {
    world.addChat(player, 'You can only cast Superheat Item on smeltable ore.');
    return;
  }

  if (player.skills.smithing.level < recipe.reqLevel) {
    world.addChat(
      player,
      `You need a Smithing level of ${recipe.reqLevel} to superheat that ore.`
    );
    return;
  }

  for (const inp of recipe.inputs) {
    if (world.countItem(player, inp.itemId) < inp.qty) {
      const missingName = ITEMS_BY_ID[inp.itemId]?.name ?? inp.itemId;
      world.addChat(
        player,
        `You need ${inp.qty} ${missingName} to superheat this bar.`
      );
      return;
    }
  }

  if (!consumeRunesForSpell(world, player, spell)) return;

  for (const inp of recipe.inputs) {
    world.removeItem(player, inp.itemId, inp.qty, { noted: false });
  }
  world.giveItem(player, recipe.barItemId, 1);
  world.grantXp(player, 'magic', spell.baseXp);
  world.grantXp(player, 'smithing', recipe.xp);
  world.notifyTutorialEvent(player, {
    kind: 'bar_smelted',
    itemId: recipe.barItemId,
  });

  const barName = ITEMS_BY_ID[recipe.barItemId]?.name ?? recipe.barItemId;
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.sendSfx(player, 'superheat');
  world.addChat(player, `You superheat the ore into a ${barName}.`);
  player.actionDelay = spell.castTicks;
  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
}

function handleEnchantSpell(
  world: WorldHost,
  player: ServerPlayer,
  spell: ResolvedSpellDef,
  slot: number
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot enchant jewellery while in a trade.');
    return;
  }
  if (player.actionDelay > 0) return;
  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }
  if (!isValidSlot(slot, INVENTORY_SIZE)) return;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return;

  const tier = spell.enchantTier;
  if (!tier) return;
  const outId = ENCHANT_MAP[tier]?.[stack.itemId];
  if (!outId || !ITEMS_BY_ID[outId]) {
    world.addChat(player, `You cannot cast ${spell.name} on that item.`);
    return;
  }

  if (!consumeRunesForSpell(world, player, spell)) return;

  world.removeItem(player, stack.itemId, 1, { slot, noted: false });
  world.giveItem(player, outId, 1);
  world.grantXp(player, 'magic', spell.baseXp);
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.sendSfx(player, 'magic_cast');
  world.addChat(
    player,
    `The spell enchants the jewellery into a ${ITEMS_BY_ID[outId].name}!`
  );
  player.actionDelay = spell.castTicks;
  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
}

function handleBonesToBananas(
  world: WorldHost,
  player: ServerPlayer,
  spell: ResolvedSpellDef
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot cast that while in a trade.');
    return;
  }
  if (player.actionDelay > 0) return;
  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }

  let boneCount = 0;
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && !s.noted && (s.itemId === 'bones' || s.itemId === 'big_bones')) {
      boneCount++;
    }
  }
  if (boneCount <= 0) {
    world.addChat(player, 'You are not holding any bones!');
    return;
  }
  if (!ITEMS_BY_ID['banana']) {
    world.addChat(player, 'Nothing interesting happens.');
    return;
  }

  if (!consumeRunesForSpell(world, player, spell)) return;

  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const s = player.inventory[i];
    if (s && !s.noted && (s.itemId === 'bones' || s.itemId === 'big_bones')) {
      player.inventory[i] = { itemId: 'banana', qty: 1 };
    }
  }
  world.grantXp(player, 'magic', spell.baseXp);
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.sendSfx(player, 'magic_cast');
  world.addChat(player, 'All bones in your inventory turn into bananas!');
  player.actionDelay = spell.castTicks;
  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
}

function handleTelekineticGrab(
  world: WorldHost,
  player: ServerPlayer,
  groundId: number
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot cast Telekinetic Grab while in a trade.');
    return;
  }
  if (player.actionDelay > 0) return;
  if (!isValidPositiveInt32(groundId)) return;

  const spell = resolveSpellDef('telekinetic_grab')!;
  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }

  const g = world.groundItems.get(groundId);
  if (!g || g.plane !== player.plane) {
    world.addChat(player, 'Too late — it is gone!');
    return;
  }
  if (
    g.ownerPlayerId !== null &&
    g.ownerPlayerId !== player.id &&
    world.tick < g.publicAtTick
  ) {
    world.addChat(player, 'You cannot see that item.');
    return;
  }

  const dist = Math.max(Math.abs(player.x - g.x), Math.abs(player.z - g.z));
  if (dist > 10) {
    world.addChat(player, 'You are too far away to cast Telekinetic Grab on that.');
    return;
  }
  if (!world.hasLineOfSight(player.plane, player.x, player.z, g.x, g.z)) {
    world.addChat(player, "You can't reach that item through a solid wall.");
    return;
  }

  const def = ITEMS_BY_ID[g.itemId];
  if (!def) return;
  const stacks = def.stackable || g.noted;
  if (stacks) {
    const info = getInventoryStackHeadroom(player, g.itemId, g.noted);
    if (info.hasStack) {
      if (info.headroom <= 0) {
        world.addChat(player, "You don't have enough inventory space.");
        return;
      }
    } else if (world.freeInventorySlots(player) < 1) {
      world.addChat(player, "You don't have enough inventory space.");
      return;
    }
  } else if (world.freeInventorySlots(player) < 1) {
    world.addChat(player, "You don't have enough inventory space.");
    return;
  }

  if (!consumeRunesForSpell(world, player, spell)) return;

  const removed = world.removeGroundItem(g.id);
  if (!removed) {
    world.addChat(player, 'Too late — it is gone!');
    return;
  }

  const added = world.giveItem(player, removed.itemId, removed.qty, {
    noted: removed.noted,
    dropIfFull: true,
  });
  world.faceTile(player, removed.x, removed.z);
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.queueProjectile({
    srcX: player.x,
    srcZ: player.z,
    dstX: removed.x,
    dstZ: removed.z,
    plane: player.plane,
    kind: ProjectileKind.TELEGRAB,
    ticks: Math.max(1, Math.min(3, Math.ceil(dist / 3))),
  });
  world.sendSfx(player, 'magic_cast');
  world.grantXp(player, 'magic', spell.baseXp);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.addChat(
    player,
    `You telekinetically grab ${added > 1 ? `${added} x ` : ''}${def.name}!`
  );
  player.actionDelay = spell.castTicks;
  player.dirty = true;
}

function handleTeleportSpell(
  world: WorldHost,
  player: ServerPlayer,
  spellId: SpellId | string
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot teleport while in a trade.');
    return;
  }
  const spell = resolveSpellDef(spellId);
  if (!spell) return;

  if (spell.kind === 'bones_to_bananas') {
    handleBonesToBananas(world, player, spell);
    return;
  }

  if (spell.kind !== 'teleport' || !spell.teleportDest) return;

  if (player.tutorialStep < 25) {
    world.addChat(
      player,
      'Complete Tutorial Island before teleporting to the mainland!'
    );
    return;
  }

  if (isPlayerTeleblocked(world, player)) {
    world.addChat(
      player,
      'A teleport block has been cast on you! You cannot teleport right now.',
      'alert'
    );
    return;
  }

  if (getWildernessLevel(player.x, player.z, player.plane) > 20) {
    world.addChat(
      player,
      'A mysterious force blocks your teleport spell above level 20 Wilderness!'
    );
    return;
  }

  if (player.skills.magic.boostedLevel < spell.level) {
    world.addChat(
      player,
      `You need a Magic level of ${spell.level} to cast ${spell.name}.`
    );
    return;
  }

  // Close open economy/dialogue modals cleanly on teleport cast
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

  if (spell.id === 'home_teleport') {
    if (player.activeSkilling?.kind === 'home_teleport') {
      return;
    }
    if (world.tick < player.inCombatUntilTick) {
      world.addChat(player, 'You cannot cast Home Teleport while in combat!');
      return;
    }
    const nowMs = Date.now();
    if (nowMs < player.homeTpReadyAt) {
      const secs = Math.ceil((player.homeTpReadyAt - nowMs) / 1000);
      world.addChat(
        player,
        `You must wait ${secs} seconds before casting Home Teleport again.`
      );
      return;
    }
    const ritualTicks = Math.max(16, spell.castTicks);
    const startTick = world.tick;
    world.clearPlayerActions(player, false);
    player.path.length = 0;
    player.activeSkilling = {
      kind: 'home_teleport',
      nextTick: startTick + ritualTicks,
      targetX: player.x,
      targetZ: player.z,
      targetPlane: player.plane,
      meta: {
        startTick,
        phase: 0,
        startHp: player.currentHp,
        peakHp: player.currentHp,
        startLastAttackedAtTick: player.lastAttackedAtTick,
        destX: spell.teleportDest.x,
        destZ: spell.teleportDest.z,
        destPlane: spell.teleportDest.plane,
      },
    };
    // Phase 0 (Ticks 0..4, 3.0s): kneel & draw glowing rune circle (+1t overlap so Phase 5 never drops to idle!)
    world.playPlayerAnim(player, 'home_tp_draw', 6);
    world.broadcastSfx(player.plane, player.x, player.z, 'home_teleport', 14);
    world.addChat(
      player,
      'You begin channelling Lumbridge Home Teleport...'
    );
    return;
  }

  if (player.pendingTeleport || player.actionDelay > 0) return;
  if (!consumeRunesForSpell(world, player, spell)) return;

  world.clearPlayerActions(player, false);
  player.path.length = 0;
  world.grantXp(player, 'magic', spell.baseXp);
  // 3 ticks origin cast + 2 ticks arrival finish so destination sector cleanly receives teleport_cast!
  world.playPlayerAnim(player, 'teleport_cast', 5);
  world.broadcastSfx(player.plane, player.x, player.z, 'teleport', 16);
  player.actionDelay = spell.castTicks;
  player.pendingTeleport = {
    plane: spell.teleportDest.plane,
    x: spell.teleportDest.x,
    z: spell.teleportDest.z,
    arriveTick: world.tick + 3,
    message: `You teleport using ${spell.name}.`,
  };
  player.dirty = true;
}

export function tickHomeTeleport(
  world: WorldHost,
  player: ServerPlayer
): void {
  const task = player.activeSkilling;
  if (!task || task.kind !== 'home_teleport') return;

  const meta = (task.meta ??= {});
  const startTick = Number(meta.startTick ?? (task.nextTick - 16));
  const peakHp = Math.max(Number(meta.peakHp ?? meta.startHp ?? player.currentHp), player.currentHp);
  meta.peakHp = peakHp;

  const startLastAttackedAtTick = Number(meta.startLastAttackedAtTick ?? 0);

  if (
    player.dead ||
    player.x !== task.targetX ||
    player.z !== task.targetZ ||
    player.plane !== task.targetPlane ||
    player.currentHp < peakHp ||
    world.tick < player.inCombatUntilTick ||
    player.lastAttackedAtTick > startLastAttackedAtTick ||
    isPlayerTeleblocked(world, player)
  ) {
    player.activeSkilling = null;
    if (
      player.animId === 'home_tp_draw' ||
      player.animId === 'home_tp_read' ||
      player.animId === 'home_tp_rise'
    ) {
      player.animId = 'idle';
      player.animUntilTick = 0;
    }
    world.addChat(player, 'Your Home Teleport was interrupted.');
    return;
  }

  const elapsed = world.tick - startTick;
  const phase = Number(meta.phase ?? 0);

  // Tick 16 (9.6s): Arrive at Lumbridge Courtyard (450, 825) with arrival flash & teleport SFX!
  if (world.tick >= task.nextTick) {
    const destX = Number(meta.destX ?? LUMBRIDGE_SPAWN.x);
    const destZ = Number(meta.destZ ?? LUMBRIDGE_SPAWN.z);
    const destPlane = (meta.destPlane ?? LUMBRIDGE_SPAWN.plane) as 0 | 1 | 2;
    player.activeSkilling = null;
    player.homeTpReadyAt = Date.now() + HOME_TP_COOLDOWN_MS;
    world.teleportPlayer(player, destPlane, destX, destZ);
    world.playPlayerAnim(player, 'teleport_cast', 2);
    world.broadcastSfx(destPlane, destX, destZ, 'teleport', 16);
    world.addChat(player, 'You arrive safely in Lumbridge Courtyard.');
    world.savePlayerDirty(player);
    return;
  }

  // Phase 2 (Ticks 12..15, 2.4s): Rise skyward in blazing ascension beam right up to tick 16 arrival!
  if (elapsed >= 12) {
    if (phase < 2) {
      meta.phase = 2;
      world.playPlayerAnim(player, 'home_tp_rise', 6);
      world.broadcastSfx(player.plane, player.x, player.z, 'teleport', 16);
    } else if (player.animId !== 'home_tp_rise' || player.animUntilTick <= world.tick + 1) {
      world.playPlayerAnim(player, 'home_tp_rise', Math.max(2, task.nextTick - world.tick + 1));
    }
    return;
  }

  // Phase 1 (Ticks 5..11, 4.2s): Kneel & read hovering arcane spellbook inside glowing rune circle!
  if (elapsed >= 5) {
    if (phase < 1) {
      meta.phase = 1;
      world.playPlayerAnim(player, 'home_tp_read', 8);
      world.broadcastSfx(player.plane, player.x, player.z, 'magic_cast', 12);
    } else if (player.animId !== 'home_tp_read' || player.animUntilTick <= world.tick + 1) {
      world.playPlayerAnim(player, 'home_tp_read', Math.max(2, 12 - elapsed + 1));
    }
    return;
  }

  // Phase 0 (Ticks 0..4, 3.0s): Keep 'home_tp_draw' locked cleanly without expiring early
  if (player.animId !== 'home_tp_draw' || player.animUntilTick <= world.tick + 1) {
    world.playPlayerAnim(player, 'home_tp_draw', Math.max(2, 5 - elapsed + 1));
  }
}

export function handleMagicMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  const raw = msg as { t: string; [k: string]: unknown };

  if (msg.t === 'cast_teleport') {
    handleTeleportSpell(world, player, msg.spellId);
    return true;
  }

  if (msg.t === 'cast_spell_item') {
    const spell = resolveSpellDef(msg.spellId);
    if (!spell) return true;
    if (spell.kind === 'alchemy') {
      handleAlchemySpell(world, player, spell, msg.slot);
    } else if (spell.kind === 'superheat') {
      handleSuperheatSpell(world, player, spell, msg.slot);
    } else if (spell.kind === 'enchant') {
      handleEnchantSpell(world, player, spell, msg.slot);
    } else if (spell.kind === 'bones_to_bananas') {
      handleBonesToBananas(world, player, spell);
    }
    return true;
  }

  if (raw.t === 'cast_spell_ground') {
    const groundId = raw.groundId as number;
    handleTelekineticGrab(world, player, groundId);
    return true;
  }

  if (raw.t === 'cast_spell_player') {
    if (player.dead || world.tick < player.stunUntilTick) return true;
    const targetPlayerId = raw.targetPlayerId ?? raw.playerId;
    if (!isValidPositiveInt32(targetPlayerId)) return true;
    const spellId = String(raw.spellId ?? '');
    const spell = resolveSpellDef(spellId);
    const defender = world.getPlayerById(targetPlayerId);
    if (!spell || !defender || defender.dead || defender.plane !== player.plane) {
      return true;
    }
    if (
      spell.kind !== 'combat' &&
      spell.kind !== 'curse' &&
      spell.kind !== 'bind' &&
      spell.kind !== 'teleblock'
    ) {
      return true;
    }
    const wildyCheck = canAttackPlayerInWilderness(player, defender);
    if (!wildyCheck.allowed) {
      if (wildyCheck.reason) world.addChat(player, wildyCheck.reason);
      return true;
    }
    const dist = Math.max(
      Math.abs(player.x - defender.x),
      Math.abs(player.z - defender.z)
    );
    if (dist > MAX_COMBAT_PACKET_DIST) {
      world.addChat(player, 'That player is too far away.');
      return true;
    }
    if (player.skills.magic.boostedLevel < spell.level) {
      world.addChat(
        player,
        `You need a Magic level of ${spell.level} to cast ${spell.name}.`
      );
      return true;
    }
    if (!hasRunesForResolvedSpell(player.inventory, player.equipment.weapon?.itemId, spell)) {
      world.addChat(player, `You do not have enough runes to cast ${spell.name}.`);
      return true;
    }

    world.clearPlayerActions(player, true);
    player.combatTargetKind = 'player';
    player.combatTargetId = defender.id;
    player.manualCastSpell = spell.id as SpellId;
    return true;
  }

  if (msg.t === 'cast_spell_npc') {
    if (player.dead || world.tick < player.stunUntilTick) return true;
    if (!isValidPositiveInt32(msg.npcId)) return true;
    const spell = resolveSpellDef(msg.spellId);
    const npc = world.getNpcById(msg.npcId);
    if (!spell || !npc || npc.dead || npc.plane !== player.plane) return true;

    if (
      spell.kind !== 'combat' &&
      spell.kind !== 'curse' &&
      spell.kind !== 'bind'
    ) {
      return true;
    }
    if (npc.archetype.combatLevel <= 0) {
      world.addChat(player, `You cannot cast ${spell.name} on ${npc.archetype.name}.`);
      return true;
    }
    if (distToNpcFootprint(player.x, player.z, npc) > MAX_COMBAT_PACKET_DIST) {
      world.addChat(player, 'That target is too far away.');
      return true;
    }
    if (player.skills.magic.boostedLevel < spell.level) {
      world.addChat(
        player,
        `You need a Magic level of ${spell.level} to cast ${spell.name}.`
      );
      return true;
    }
    if (!hasRunesForResolvedSpell(player.inventory, player.equipment.weapon?.itemId, spell)) {
      world.addChat(player, `You do not have enough runes to cast ${spell.name}.`);
      return true;
    }
    if (spell.undeadOnly && !npc.archetype.undead) {
      world.addChat(player, 'This spell only affects undead creatures.');
      return true;
    }

    world.clearPlayerActions(player, true);
    player.combatTargetKind = 'npc';
    player.combatTargetId = npc.id;
    player.manualCastSpell = spell.id as SpellId;
    return true;
  }

  if (msg.t === 'set_autocast') {
    if (msg.spellId === null) {
      player.autocastSpell = null;
      if (
        player.combatStyle === 'autocast' ||
        player.combatStyle === 'defensive_autocast'
      ) {
        player.combatStyle = 'accurate';
      }
      world.sendJson(player, {
        t: 'state_sync',
        state: {
          autocastSpell: null,
          combatStyle: player.combatStyle,
        },
      });
      player.dirty = true;
      return true;
    }

    const spell = resolveSpellDef(msg.spellId);
    if (!spell || !spell.autocastable) {
      world.addChat(player, 'That spell cannot be autocast.');
      return true;
    }
    if (player.skills.magic.level < spell.level) {
      world.addChat(
        player,
        `You need a Magic level of ${spell.level} to autocast ${spell.name}.`
      );
      return true;
    }
    player.autocastSpell = spell.id as SpellId;
    if (
      player.combatStyle !== 'autocast' &&
      player.combatStyle !== 'defensive_autocast'
    ) {
      player.combatStyle = 'autocast';
    }
    world.addChat(player, `Autocast set to ${spell.name}.`);
    world.sendJson(player, {
      t: 'state_sync',
      state: {
        autocastSpell: player.autocastSpell,
        combatStyle: player.combatStyle,
      },
    });
    player.dirty = true;
    return true;
  }

  return false;
}

export function getStaffInfiniteRune(
  weaponItemId: string | undefined
): string | undefined {
  return getFreeRuneForWeapon(weaponItemId);
}
