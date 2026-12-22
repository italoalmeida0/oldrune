// Authentic 2007 OSRS Combat Engine:
// Exact Melee/Ranged/Magic Rolls, Attack Styles (+3/+1), Weapon Speeds (3-7t),
// LOS Safespotting, Special Attacks (DDS, D-Scim, Rune Scim, MSB), Food (+3t) & Potions (0t),
// Equipment Switching, Auto-Retaliate, and Death / Keep-3 (+1 Protect Item) Mechanics.

import {
  CollisionFlag,
  EQUIPMENT_SLOTS,
  HitsplatKind,
  INVENTORY_SIZE,
  LUMBRIDGE_SPAWN,
  MAX_RUN_ENERGY,
  MAX_SPEC_ENERGY,
  ProjectileKind,
  getWildernessLevel,
  type AnimId,
  type AttackType,
  type CombatStyle,
  type EquipmentSlot,
  type HitsplatType,
  type ItemStack,
  type Plane,
} from '../../shared/types.js';
import { TUTORIAL_ANCHORS } from '../../shared/regions/tutorial.js';
import {
  SKILL_IDS,
  SKILL_META,
  calcHitChance,
  calcMeleeOrRangedMaxHit,
  type SkillId,
} from '../../shared/skills.js';
import {
  ITEMS_BY_ID,
  type ItemDef,
} from '../../shared/items.js';
import { playPlayerBlockAnim } from './animHelpers.js';
import {
  getCachedEquipmentBonuses,
  getCachedPrayerMultipliers,
} from './perfCache.js';
import {
  applyBonusSpecialAndSetPostHit,
  clearPlayerPoison,
  fermentSingleWineSlot,
  getBonusMaxHitMultiplier,
  getBonusSpecSfx,
  handleBonusPotionDrink,
  onBonusNpcDamaged,
  shouldBonusAttackBypassProtection,
  tryHandleInstantSpecialToggle,
} from './bonus_expansion.js';
import {
  applyWave6SpecialPostHit,
  executeDragonClawsSpec,
  getDarkBowSpecMinHit,
  getSlayerDamageMultiplier,
  getWave6SpecSfx,
  isWave6AuthenticSpecWeapon,
} from './wave6_endgame.js';
import {
  computeLostStacksGravestoneFee,
  createOrMergePlayerGravestone,
  isSafeDeathArea,
} from './death.js';

const CARDINAL_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
];

// Combat pursuit path cache: avoids re-running BFS every tick for 10,000 simultaneous chasers!
const lastChaseCache = new WeakMap<
  ServerPlayer,
  { kind: 'npc' | 'player'; targetId: number; x: number; z: number; tick: number }
>();

function shouldRequeueChasePath(
  player: ServerPlayer,
  kind: 'npc' | 'player',
  targetId: number,
  targetX: number,
  targetZ: number,
  now: number
): boolean {
  const prev = lastChaseCache.get(player);
  if (
    prev &&
    prev.kind === kind &&
    prev.targetId === targetId &&
    prev.x === targetX &&
    prev.z === targetZ &&
    player.path.length > 0 &&
    now - prev.tick < 4
  ) {
    return false;
  }
  if (prev) {
    prev.kind = kind;
    prev.targetId = targetId;
    prev.x = targetX;
    prev.z = targetZ;
    prev.tick = now;
  } else {
    lastChaseCache.set(player, { kind, targetId, x: targetX, z: targetZ, tick: now });
  }
  return true;
}
import { getTileIndex } from '../../shared/worldMap.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { ServerNpc, ServerPlayer, WorldHost } from '../types.js';
import {
  applyProtectionPrayerDamage,
  clearAllPrayers,
  disableOverheadPrayers,
} from './prayer.js';
import {
  castCombatSpellOnNpc,
  castCombatSpellOnPlayer,
  getClosestNpcTile,
  setNpcLastHitStyle,
} from './magic.js';
import {
  applyWildernessSkullIfAggressor,
  canPlayerEngageNpcCombat,
  canPlayerEngagePlayerCombat,
  clearPlayerPvpDamage,
  clearPlayerSkull,
  clearPlayerTeleBlock,
  clearPlayerWildernessState,
  isPlayerSkulled,
  isPlayerTeleblocked,
  recordNpcAttackedBy,
  recordPlayerAttackedBy,
  recordPlayerPvpDamage,
  resolvePvpKillerId,
} from './wilderness.js';
import { cancelPlayerTrade } from './trading.js';
import {
  MAX_COMBAT_PACKET_DIST,
  MAX_INT32,
  distToNpcFootprint,
  getInventoryStackHeadroom,
  isValidPositiveInt32,
  isValidSlot,
} from './security.js';

const VALID_EQUIPMENT_SLOTS = new Set<string>(EQUIPMENT_SLOTS);
const VALID_COMBAT_STYLES = new Set<string>([
  'accurate',
  'aggressive',
  'defensive',
  'controlled',
  'rapid',
  'longrange',
  'autocast',
  'defensive_autocast',
]);

export type OnNpcKilledHandler = (
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
) => void;

// ============================================================================
// GEOMETRY, WALL-EDGE MELEE CHECK & DEFENSE FORMULAS
// ============================================================================

export function isWallBlockedBetween(
  world: WorldHost,
  plane: Plane,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const grid = world.map.collision;
  const f1 = grid[getTileIndex(plane, x1, z1)];
  const f2 = grid[getTileIndex(plane, x2, z2)];
  if (dx === 1 && dz === 0) {
    return (
      (f1 & CollisionFlag.WALL_EAST) !== 0 ||
      (f2 & CollisionFlag.WALL_WEST) !== 0
    );
  }
  if (dx === -1 && dz === 0) {
    return (
      (f1 & CollisionFlag.WALL_WEST) !== 0 ||
      (f2 & CollisionFlag.WALL_EAST) !== 0
    );
  }
  if (dx === 0 && dz === 1) {
    return (
      (f1 & CollisionFlag.WALL_SOUTH) !== 0 ||
      (f2 & CollisionFlag.WALL_NORTH) !== 0
    );
  }
  if (dx === 0 && dz === -1) {
    return (
      (f1 & CollisionFlag.WALL_NORTH) !== 0 ||
      (f2 & CollisionFlag.WALL_SOUTH) !== 0
    );
  }
  return true;
}

/**
 * Checks if player at (px, pz) is strictly cardinal-adjacent (|dx|+|dz| === 1)
 * to ANY tile in the NPC's SW-anchored footprint AND unobstructed by a wall/fence/door.
 */
export function isMeleeAdjacentToNpc(
  world: WorldHost,
  plane: Plane,
  px: number,
  pz: number,
  npc: ServerNpc
): boolean {
  const size = npc.archetype.size;
  for (let ox = 0; ox < size; ox++) {
    for (let oz = 0; oz < size; oz++) {
      const tx = npc.x + ox;
      const tz = npc.z - oz;
      if (Math.abs(px - tx) + Math.abs(pz - tz) === 1) {
        if (!isWallBlockedBetween(world, plane, px, pz, tx, tz)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isOverlappingNpc(
  px: number,
  pz: number,
  npc: ServerNpc
): boolean {
  const size = npc.archetype.size;
  return (
    px >= npc.x &&
    px <= npc.x + size - 1 &&
    pz >= npc.z - size + 1 &&
    pz <= npc.z
  );
}

/**
 * Authentic OSRS Player Defence Roll:
 * - Melee/Ranged: E_def * (styleDefBonus + 64)
 * - Magic: 70% Magic / 30% Defence split!
 */
export function calcPlayerDefenceRoll(
  player: ServerPlayer,
  attackType: AttackType
): number {
  const bonuses = getCachedEquipmentBonuses(player);
  const prayerMult = getCachedPrayerMultipliers(player.activePrayers);
  const styleDefBonus =
    player.combatStyle === 'defensive' ||
    player.combatStyle === 'longrange' ||
    player.combatStyle === 'defensive_autocast'
      ? 3
      : player.combatStyle === 'controlled'
        ? 1
        : 0;

  if (attackType === 'magic') {
    const effMag = Math.floor(
      0.7 * Math.floor(player.skills.magic.boostedLevel * prayerMult.mag)
    );
    const effDef = Math.floor(
      0.3 *
        (Math.floor(player.skills.defence.boostedLevel * prayerMult.def) +
          styleDefBonus)
    );
    return (effMag + effDef + 8) * (bonuses.magicDef + 64);
  }

  const effDef =
    Math.floor(player.skills.defence.boostedLevel * prayerMult.def) +
    styleDefBonus +
    8;
  const equipDef =
    attackType === 'stab'
      ? bonuses.stabDef
      : attackType === 'slash'
        ? bonuses.slashDef
        : attackType === 'crush'
          ? bonuses.crushDef
          : bonuses.rangedDef;

  return effDef * (equipDef + 64);
}

// ============================================================================
// WEAPON HELPERS & ATTACK STYLE RESOLUTION
// ============================================================================

function getEquippedWeapon(player: ServerPlayer): ItemDef | undefined {
  const id = player.equipment.weapon?.itemId;
  return id ? ITEMS_BY_ID[id] : undefined;
}

function isRangedWeapon(weapon: ItemDef | undefined): boolean {
  return (
    weapon?.weaponStyle === 'shortbow' ||
    weapon?.weaponStyle === 'longbow' ||
    Boolean(weapon?.id.includes('crossbow'))
  );
}

/** Authentic OSRS weapon attack speed in 0.6s ticks (4-tick Maces, 6-tick Warhammers, 4-tick Shortbows, 6-tick Longbows!) */
function getWeaponAttackSpeed(weapon: ItemDef | undefined): number {
  if (!weapon) return 4;
  if (weapon.id === 'karils_crossbow') return 4;
  if (weapon.id === 'veracs_flail') return 5;
  if (weapon.id.includes('crossbow')) return 6;
  if (weapon.id.includes('warhammer')) return 6;
  if (weapon.weaponStyle === 'mace') return 4;
  if (weapon.weaponStyle === 'shortbow') return 4;
  if (weapon.weaponStyle === 'longbow') return 6;
  return weapon.attackSpeed ?? 4;
}

/** Authentic OSRS ranged weapon base attack range (Shortbows 7, Longbows 10, Crossbows 7) */
function getRangedWeaponBaseRange(weapon: ItemDef): number {
  if (weapon.weaponStyle === 'longbow') return 10;
  if (weapon.id.includes('crossbow')) return 7;
  return weapon.attackRange ?? 7;
}

const ARROW_TIER: Record<string, number> = {
  training_arrows: 1,
  bronze_arrow: 1,
  iron_arrow: 1,
  steel_arrow: 2,
  mithril_arrow: 3,
  adamant_arrow: 4,
  broad_arrows: 4,
  rune_arrow: 5,
  dragon_arrow: 6,
  dragon_arrows: 6,
};

/** Authentic OSRS bow-to-arrow & crossbow-to-bolt compatibility gate! */
function canBowFireAmmo(
  weapon: ItemDef,
  ammoItemId: string
): { ok: boolean; reason?: string } {
  const isCrossbow = weapon.id.includes('crossbow');
  const isBolt = ammoItemId.includes('bolt');
  if (isCrossbow) {
    return isBolt
      ? { ok: true }
      : { ok: false, reason: 'You must use bolts with a crossbow.' };
  }
  if (isBolt) {
    return { ok: false, reason: 'You cannot fire bolts from a bow.' };
  }

  const arrowTier = ARROW_TIER[ammoItemId];
  if (arrowTier === undefined) {
    return { ok: false, reason: 'You cannot use that ammo with your bow.' };
  }

  let maxBowTier = 1; // Regular shortbow/longbow -> Bronze/Iron/Training
  if (weapon.id.startsWith('oak_')) maxBowTier = 2; // Steel
  else if (weapon.id.startsWith('willow_')) maxBowTier = 3; // Mithril
  else if (weapon.id.startsWith('maple_')) maxBowTier = 4; // Adamant
  else if (
    weapon.id.startsWith('yew_') ||
    weapon.id.startsWith('magic_') ||
    weapon.id === 'dark_bow'
  ) {
    maxBowTier = 6; // Rune / Dragon+
  }

  if (arrowTier > maxBowTier) {
    return {
      ok: false,
      reason: `Your ${weapon.name} is not strong enough to fire those arrows.`,
    };
  }
  return { ok: true };
}

/** Authentic OSRS special-attack whitelist: suppresses non-OSRS fake specs on F2P metal scimitars & regular bows! */
const AUTHENTIC_SPEC_WEAPONS = new Set([
  'dragon_dagger',
  'dragon_dagger_p',
  'dragon_scimitar',
  'dragon_longsword',
  'dragon_mace',
  'dragon_battleaxe',
  'dragon_2h_sword',
  'dragon_claws',
  'magic_shortbow',
  'magic_longbow',
  'dark_bow',
  'granite_maul',
  'abyssal_whip',
  'ancient_mace',
  'rune_throwing_axe',
  'armadyl_godsword',
  'saradomin_godsword',
  'bandos_godsword',
  'zamorak_godsword',
]);

function getAuthenticSpecialAttack(weapon: ItemDef | undefined) {
  if (!weapon?.specialAttack) return undefined;
  if (!AUTHENTIC_SPEC_WEAPONS.has(weapon.id) && !isWave6AuthenticSpecWeapon(weapon.id)) {
    return undefined;
  }
  return weapon.specialAttack;
}

function resolveSpecSfx(specId: import('../../shared/items.js').SpecialAttackDef['id'] | undefined): string {
  return getWave6SpecSfx(specId) ?? getBonusSpecSfx(specId);
}

function resolveMeleeAttackType(
  weapon: ItemDef | undefined,
  style: CombatStyle
): 'stab' | 'slash' | 'crush' {
  const ws = weapon?.weaponStyle ?? 'unarmed';
  switch (ws) {
    case 'dagger':
      return style === 'controlled' ? 'slash' : 'stab';
    case 'sword':
      return style === 'defensive' ? 'slash' : 'stab';
    case 'scimitar':
    case 'longsword':
      return style === 'controlled' ? 'stab' : 'slash';
    case 'axe':
    case 'battleaxe':
    case 'two_handed':
      return style === 'defensive' ? 'crush' : 'slash';
    case 'pickaxe':
      return style === 'aggressive' ? 'crush' : 'stab';
    case 'mace':
      return style === 'controlled' ? 'stab' : 'crush';
    case 'staff':
    case 'unarmed':
    default:
      return 'crush';
  }
}

function animForMeleeType(type: 'stab' | 'slash' | 'crush'): AnimId {
  if (type === 'stab') return 'attack_stab';
  if (type === 'slash') return 'attack_slash';
  return 'attack_crush';
}

function normalizeCombatStyleForWeapon(
  player: ServerPlayer,
  weapon: ItemDef | undefined
): void {
  if (isRangedWeapon(weapon)) {
    if (
      player.combatStyle !== 'accurate' &&
      player.combatStyle !== 'rapid' &&
      player.combatStyle !== 'longrange'
    ) {
      player.combatStyle = 'rapid';
    }
    player.autocastSpell = null;
  } else {
    if (
      player.combatStyle === 'rapid' ||
      player.combatStyle === 'longrange'
    ) {
      player.combatStyle = 'accurate';
    }
    if (
      weapon?.weaponStyle !== 'staff' &&
      (player.combatStyle === 'autocast' ||
        player.combatStyle === 'defensive_autocast')
    ) {
      player.combatStyle = 'accurate';
      player.autocastSpell = null;
    }
  }
}

// ============================================================================
// EQUIPMENT, FOOD & POTIONS
// ============================================================================

const DRAGON_SLAYER_REQ_ITEMS = new Set([
  'rune_platebody',
  'rune_platebody_g',
  'rune_platebody_t',
  'saradomin_platebody',
  'zamorak_platebody',
  'guthix_platebody',
  'green_dhide_body',
]);

const DEMON_NPC_TYPES = new Set([
  'delrith',
  'lesser_demon',
  'greater_demon',
  'black_demon',
  'imp',
]);

const antifireUntilTick = new Map<number, number>();

export interface PendingPlayerDeath {
  deathPlane: Plane;
  deathX: number;
  deathZ: number;
  safeDeath: boolean;
  wildyLevel: number;
  killerPlayerId: number | null;
  isWildyPvpDeath: boolean;
  skulled: boolean;
  protectItem: boolean;
}

const pendingDeaths = new Map<number, PendingPlayerDeath>();

export function hasPendingPlayerDeath(playerId: number): boolean {
  return pendingDeaths.has(playerId);
}

export function clearPlayerCombatState(playerId: number): void {
  antifireUntilTick.delete(playerId);
  pendingDeaths.delete(playerId);
  clearPlayerPoison(playerId);
  clearPlayerWildernessState(playerId);
}

export function hasAntifireProtection(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  return (antifireUntilTick.get(player.id) ?? 0) > world.tick;
}

export function equipItem(
  world: WorldHost,
  player: ServerPlayer,
  invSlot: number
): void {
  if (player.dead || world.tick < player.stunUntilTick) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot equip items while in a trade.');
    return;
  }
  if (!isValidSlot(invSlot, INVENTORY_SIZE)) return;
  const stack = player.inventory[invSlot];
  if (!stack || stack.noted) {
    world.addChat(player, 'You cannot equip that.');
    return;
  }

  const def = ITEMS_BY_ID[stack.itemId];
  if (!def || !def.equipSlot) {
    world.addChat(player, 'You cannot wear or wield that item.');
    return;
  }

  // Dragon Slayer quest gate (Rune Platebody & Green D'hide Body)
  if (
    DRAGON_SLAYER_REQ_ITEMS.has(def.id) &&
    (player.quests.dragon_slayer ?? 0) < 5
  ) {
    world.addChat(
      player,
      `You must complete the Dragon Slayer quest before you can wear a ${def.name}.`,
      'game'
    );
    return;
  }

  // Verify level requirements
  if (def.reqLevels) {
    for (const [skillKey, reqLvl] of Object.entries(def.reqLevels)) {
      const skill = skillKey as SkillId;
      if (reqLvl && player.skills[skill].level < reqLvl) {
        const verb = def.equipSlot === 'weapon' ? 'wield' : 'wear';
        world.addChat(
          player,
          `You need a ${SKILL_META[skill].name} level of ${reqLvl} to ${verb} ${def.name}.`
        );
        return;
      }
    }
  }

  const targetSlot: EquipmentSlot = def.equipSlot;

  // Stackable ammo combining into ammo slot (with strict MAX_INT32 overflow guard!)
  if (
    targetSlot === 'ammo' &&
    def.stackable &&
    player.equipment.ammo &&
    player.equipment.ammo.itemId === stack.itemId
  ) {
    const headroom = Math.max(0, MAX_INT32 - player.equipment.ammo.qty);
    if (headroom <= 0) {
      world.addChat(player, 'Your quiver cannot hold any more ammo.');
      return;
    }
    const moveQty = Math.min(stack.qty, headroom);
    player.equipment.ammo.qty += moveQty;
    if (moveQty >= stack.qty) {
      player.inventory[invSlot] = null;
    } else {
      stack.qty -= moveQty;
    }
    world.recalcWeight(player);
    world.sendEquipment(player);
    world.sendInventory(player);
    world.sendSfx(player, 'equip');
    world.notifyTutorialEvent(player, { kind: 'item_equipped', itemId: def.id });
    player.dirty = true;
    return;
  }

  // Handle two-handed weapon & shield mutual exclusion
  const existingTarget = player.equipment[targetSlot];
  let extraDisplaced: ItemStack | null = null;

  if (targetSlot === 'weapon' && def.twoHanded && player.equipment.shield) {
    if (existingTarget && world.freeInventorySlots(player) < 1) {
      world.addChat(
        player,
        'You do not have enough free inventory space to wield a two-handed weapon.'
      );
      return;
    }
    extraDisplaced = player.equipment.shield;
    delete player.equipment.shield;
  } else if (targetSlot === 'shield' && player.equipment.weapon) {
    const curWep = ITEMS_BY_ID[player.equipment.weapon.itemId];
    if (curWep?.twoHanded) {
      if (existingTarget && world.freeInventorySlots(player) < 1) {
        world.addChat(
          player,
          'You do not have enough free inventory space to unequip your two-handed weapon.'
        );
        return;
      }
      extraDisplaced = player.equipment.weapon;
      delete player.equipment.weapon;
    }
  }

  // Perform swap
  player.equipment[targetSlot] = { itemId: stack.itemId, qty: stack.qty };
  if (existingTarget) {
    player.inventory[invSlot] = {
      itemId: existingTarget.itemId,
      qty: existingTarget.qty,
    };
  } else {
    player.inventory[invSlot] = null;
  }

  if (extraDisplaced) {
    if (player.inventory[invSlot] === null) {
      player.inventory[invSlot] = extraDisplaced;
    } else {
      world.giveItem(player, extraDisplaced.itemId, extraDisplaced.qty, {
        dropIfFull: true,
      });
    }
  }

  if (targetSlot === 'weapon' || extraDisplaced) {
    player.specArmed = false;
    normalizeCombatStyleForWeapon(player, getEquippedWeapon(player));
  }

  player.metaVersion++;
  world.recalcWeight(player);
  world.sendEquipment(player);
  world.sendInventory(player);
  world.sendSfx(player, 'equip');
  world.notifyTutorialEvent(player, { kind: 'item_equipped', itemId: def.id });
  player.dirty = true;
}

export function unequipItem(
  world: WorldHost,
  player: ServerPlayer,
  equipSlot: EquipmentSlot
): void {
  if (player.dead) return;
  if (player.activeTradeId) {
    world.addChat(player, 'You cannot unequip items while in a trade.');
    return;
  }
  if (typeof equipSlot !== 'string' || !VALID_EQUIPMENT_SLOTS.has(equipSlot)) {
    return;
  }
  const equipped = player.equipment[equipSlot];
  if (!equipped) return;

  const def = ITEMS_BY_ID[equipped.itemId];
  if (def?.stackable) {
    const info = getInventoryStackHeadroom(player, equipped.itemId, false);
    if (info.hasStack) {
      if (equipped.qty > info.headroom) {
        world.addChat(player, 'You do not have enough free inventory space.');
        return;
      }
    } else if (world.freeInventorySlots(player) < 1) {
      world.addChat(player, 'You do not have enough free inventory space.');
      return;
    }
  } else if (!world.hasSpaceFor(player, [{ itemId: equipped.itemId, qty: equipped.qty }])) {
    world.addChat(player, 'You do not have enough free inventory space.');
    return;
  }

  delete player.equipment[equipSlot];
  world.giveItem(player, equipped.itemId, equipped.qty);

  if (equipSlot === 'weapon') {
    player.specArmed = false;
    normalizeCombatStyleForWeapon(player, undefined);
  }

  player.metaVersion++;
  world.recalcWeight(player);
  world.sendEquipment(player);
  world.sendInventory(player);
  world.sendSfx(player, 'equip');
  player.dirty = true;
}

const EMPTY_CONTAINER_BY_FOOD: Record<string, string> = {
  jug_of_wine: 'jug',
  jug_of_bad_wine: 'jug',
  stew: 'bowl',
  curry: 'bowl',
  beer: 'beer_glass',
  asgarnian_ale: 'beer_glass',
  wizards_mind_bomb: 'beer_glass',
  dwarven_stout: 'beer_glass',
  cup_of_tea: 'empty_cup',
  half_redberry_pie: 'pie_dish',
  half_meat_pie: 'pie_dish',
  half_apple_pie: 'pie_dish',
  half_plain_pie: 'pie_dish',
};

function isComboFastFood(itemId: string): boolean {
  return (
    itemId.includes('pizza') ||
    itemId.includes('_pie') ||
    itemId === 'karambwan'
  );
}

export function eatFood(
  world: WorldHost,
  player: ServerPlayer,
  invSlot: number
): boolean {
  if (player.dead || world.tick < player.stunUntilTick) return false;
  if (player.activeTradeId) return false;
  if (!isValidSlot(invSlot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[invSlot];
  if (!stack || stack.noted) return false;
  // Allow instant manual fermentation when clicking Drink/Eat on Unfermented wine!
  if (stack.itemId === 'unfermented_wine') {
    return fermentSingleWineSlot(world, player, invSlot);
  }
  const def = ITEMS_BY_ID[stack.itemId];
  if (!def || def.healAmount === undefined) return false;

  // Authentic F2P Pizza / Pie combo-eat: allows 1-tick follow-up bite / combo after solid food!
  const fastCombo = isComboFastFood(def.id);
  if (fastCombo ? player.eatDelay > 1 : player.eatDelay > 0) return true;

  // Replace multi-bite food, return empty dish/jug/bowl/glass if registered, or consume slot
  if (def.edibleNextItemId && ITEMS_BY_ID[def.edibleNextItemId]) {
    player.inventory[invSlot] = { itemId: def.edibleNextItemId, qty: 1 };
  } else {
    const emptyContainer =
      EMPTY_CONTAINER_BY_FOOD[def.id] ??
      (def.id.endsWith('_pie') ? 'pie_dish' : undefined);
    if (emptyContainer && ITEMS_BY_ID[emptyContainer]) {
      player.inventory[invSlot] = { itemId: emptyContainer, qty: 1 };
    } else {
      world.removeItem(player, def.id, 1, { slot: invSlot, noted: false });
    }
  }

  const maxHp = player.skills.hitpoints.level;
  const prevHp = player.currentHp;
  let customMessage: string | null = null;
  let healAmt = def.healAmount;

  // Authentic OSRS Kebab 5-outcome RNG roll!
  if (def.id === 'kebab') {
    const r = Math.random();
    if (r < 0.1) {
      healAmt = 0;
      customMessage = 'Oops! It went down the wrong way.';
    } else if (r < 0.71) {
      healAmt = Math.floor(maxHp * 0.1) + 3;
      customMessage = 'It restores some life points.';
    } else if (r < 0.92) {
      healAmt = 10 + Math.floor(Math.random() * 11);
      customMessage = 'That was a good kebab. You feel a lot better.';
    } else if (r < 0.96) {
      healAmt = 30;
      for (const sk of ['attack', 'strength', 'defence'] as const) {
        const st = player.skills[sk];
        st.boostedLevel = Math.max(st.boostedLevel, st.level + 2);
      }
      customMessage = 'Wow, that was an amazing kebab! You feel really invigorated.';
    } else {
      healAmt = 0;
      const combatSkills = ['attack', 'strength', 'defence', 'ranged', 'magic'] as const;
      const drainSkill = combatSkills[Math.floor(Math.random() * combatSkills.length)];
      player.skills[drainSkill].boostedLevel = Math.max(
        1,
        player.skills[drainSkill].boostedLevel - 3
      );
      customMessage = "That kebab didn't seem to do a lot.";
    }
  }

  player.currentHp = Math.min(maxHp, player.currentHp + healAmt);
  player.skills.hitpoints.boostedLevel = player.currentHp;

  // Special edible boosts & authentic pub alcohol stat boosts/drains
  if (def.edibleBoost) {
    const st = player.skills[def.edibleBoost.skill];
    st.boostedLevel = Math.max(
      st.boostedLevel,
      st.level + def.edibleBoost.amount
    );
  }
  if (def.id === 'beer') {
    const str = player.skills.strength;
    str.boostedLevel = Math.max(str.boostedLevel, str.level + 1);
    const atkDrain = Math.max(2, Math.floor(player.skills.attack.level * 0.06));
    player.skills.attack.boostedLevel = Math.max(
      1,
      player.skills.attack.boostedLevel - atkDrain
    );
  } else if (def.id === 'asgarnian_ale') {
    const str = player.skills.strength;
    str.boostedLevel = Math.max(str.boostedLevel, str.level + 2);
    player.skills.attack.boostedLevel = Math.max(
      1,
      player.skills.attack.boostedLevel - 4
    );
  } else if (def.id === 'wizards_mind_bomb') {
    const mag = player.skills.magic;
    const boost = mag.level >= 50 ? 3 : 2;
    mag.boostedLevel = Math.max(mag.boostedLevel, mag.level + boost);
    player.skills.attack.boostedLevel = Math.max(1, player.skills.attack.boostedLevel - 4);
    player.skills.strength.boostedLevel = Math.max(1, player.skills.strength.boostedLevel - 3);
    player.skills.defence.boostedLevel = Math.max(1, player.skills.defence.boostedLevel - 3);
  } else if (def.id === 'dwarven_stout') {
    const min = player.skills.mining;
    const smi = player.skills.smithing;
    min.boostedLevel = Math.max(min.boostedLevel, min.level + 1);
    smi.boostedLevel = Math.max(smi.boostedLevel, smi.level + 1);
    player.skills.attack.boostedLevel = Math.max(1, player.skills.attack.boostedLevel - 2);
    player.skills.strength.boostedLevel = Math.max(1, player.skills.strength.boostedLevel - 2);
    player.skills.defence.boostedLevel = Math.max(1, player.skills.defence.boostedLevel - 2);
  } else if (def.id === 'jug_of_wine') {
    player.skills.attack.boostedLevel = Math.max(
      1,
      player.skills.attack.boostedLevel - 2
    );
  }

  // Authentic OSRS Food Rule: adds attack delay WITHOUT cancelling combatTargetId!
  player.attackDelay = Math.max(0, player.attackDelay) + (fastCombo ? 1 : 3);
  player.eatDelay = fastCombo ? 1 : 3;

  const isDrinkable =
    def.id === 'jug_of_wine' ||
    def.id === 'jug_of_bad_wine' ||
    def.id === 'beer' ||
    def.id === 'asgarnian_ale' ||
    def.id === 'wizards_mind_bomb' ||
    def.id === 'dwarven_stout' ||
    def.id === 'cup_of_tea';

  world.playPlayerAnim(player, isDrinkable ? 'drink_potion' : 'eat', 2);
  world.sendSfx(player, isDrinkable ? 'drink' : 'eat');
  world.addChat(
    player,
    def.id === 'jug_of_bad_wine'
      ? 'You drink the bad wine. Ugh, it tastes awful!'
      : isDrinkable
        ? `You drink the ${def.name.toLowerCase()}.`
        : `You eat the ${def.name.toLowerCase()}.`
  );
  if (customMessage) {
    world.addChat(player, customMessage);
  } else if (player.currentHp > prevHp) {
    world.addChat(player, 'It heals some health.');
  }

  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSkills(player);
  player.dirty = true;
  return true;
}

export function drinkPotion(
  world: WorldHost,
  player: ServerPlayer,
  invSlot: number
): boolean {
  if (handleBonusPotionDrink(world, player, invSlot)) return true;
  if (player.dead || world.tick < player.stunUntilTick) return false;
  if (player.activeTradeId) return false;
  if (!isValidSlot(invSlot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[invSlot];
  if (!stack || stack.noted) return false;
  // Allow instant manual fermentation when clicking Drink/Eat on Unfermented wine!
  if (stack.itemId === 'unfermented_wine') {
    return fermentSingleWineSlot(world, player, invSlot);
  }
  const def = ITEMS_BY_ID[stack.itemId];
  if (!def || !def.potionEffect) return false;

  if (player.potionDelay > 0) return true;

  const eff = def.potionEffect;
  player.inventory[invSlot] = { itemId: eff.nextItemId, qty: 1 };

  // Authentic OSRS Potion Rule: 0 attack delay! Can combo with food on same tick!
  player.potionDelay = 3;

  if (
    eff.stat === 'attack' ||
    eff.stat === 'strength' ||
    eff.stat === 'defence'
  ) {
    const st = player.skills[eff.stat];
    const targetLvl =
      st.level +
      Math.floor((eff.flatBoost ?? 0) + (eff.pctBoost ?? 0) * st.level);
    if (targetLvl > st.boostedLevel) {
      st.boostedLevel = targetLvl;
    }
    world.sendSkills(player);
  } else if (eff.stat === 'prayer') {
    const base = player.skills.prayer.level;
    const restore =
      (eff.flatBoost ?? 7) + Math.floor((eff.pctBoost ?? 0.25) * base);
    player.currentPrayer = Math.min(base, player.currentPrayer + restore);
    player.skills.prayer.boostedLevel = player.currentPrayer;
    world.sendPrayers(player);
    world.sendSkills(player);
  } else if (eff.stat === 'run_energy') {
    const restoreUnits = eff.energyRestore ?? (def.id.startsWith('super_energy_') ? 2000 : 1000);
    player.runEnergy = Math.min(MAX_RUN_ENERGY, player.runEnergy + restoreUnits);
    world.sendJson(player, { t: 'state_sync', state: { runEnergy: player.runEnergy } });
  }

  world.playPlayerAnim(player, 'drink_potion', 2);
  world.sendSfx(player, 'drink');
  if (def.id.startsWith('antifire_potion_')) {
    antifireUntilTick.set(player.id, world.tick + 600);
    world.addChat(
      player,
      'You drink some of your antifire potion. You feel strongly resistant to dragonfire!'
    );
  } else if (eff.stat === 'run_energy') {
    const pct = Math.round((eff.energyRestore ?? (def.id.startsWith('super_energy_') ? 2000 : 1000)) / 100);
    const cleanName = def.name.replace(/\(\d\)$/, '').toLowerCase();
    world.addChat(player, `You drink some of your ${cleanName}. (+${pct}% run energy)`);
  } else {
    const cleanName = def.name.replace(/\(\d\)$/, '').toLowerCase();
    world.addChat(player, `You drink some of your ${cleanName}.`);
  }

  world.recalcWeight(player);
  world.sendInventory(player);
  player.dirty = true;
  return true;
}

// ============================================================================
// DAMAGE APPLICATION & DEATH / KEEP-3 (+1 PROTECT ITEM)
// ============================================================================

export interface KeptOnDeathResult {
  skulled: boolean;
  protectItem: boolean;
  wildernessLevel: number;
  kept: ItemStack[];
  lost: ItemStack[];
  riskValueGp: number;
  gravestoneFeeGp: number;
  isSafeArea: boolean;
  goesToGravestone: boolean;
}

export function computeItemsKeptOnDeath(
  world: WorldHost,
  player: ServerPlayer,
  opts?: {
    pvpDeath?: boolean;
    skulledOverride?: boolean;
    protectItemOverride?: boolean;
    safeAreaOverride?: boolean;
    wildernessLevelOverride?: number;
  }
): KeptOnDeathResult {
  const skulled =
    opts?.skulledOverride !== undefined
      ? opts.skulledOverride
      : isPlayerSkulled(world, player);
  const mult = getCachedPrayerMultipliers(player.activePrayers);
  const protectItem =
    opts?.protectItemOverride !== undefined
      ? opts.protectItemOverride
      : Boolean(mult.protectItem);
  const wildernessLevel =
    opts?.wildernessLevelOverride !== undefined
      ? opts.wildernessLevelOverride
      : getWildernessLevel(player.x, player.z, player.plane);
  const isSafeArea =
    opts?.safeAreaOverride !== undefined
      ? opts.safeAreaOverride
      : isSafeDeathArea(player);
  const isPvp =
    Boolean(opts?.pvpDeath) ||
    (opts?.pvpDeath === undefined && wildernessLevel > 0 && skulled);
  const keepCount = (isPvp && skulled ? 0 : 3) + (protectItem ? 1 : 0);

  interface CarriedEntry {
    itemId: string;
    qty: number;
    noted: boolean;
    unitValue: number;
  }

  const untradeables: CarriedEntry[] = [];
  const dropCandidates: CarriedEntry[] = [];

  const pushStack = (stack: ItemStack | null | undefined) => {
    if (!stack || stack.qty <= 0) return;
    const def = ITEMS_BY_ID[stack.itemId];
    const unitValue = def?.value ?? 0;
    const untradeable = def ? !def.tradeable : false;

    if (isSafeArea || untradeable) {
      untradeables.push({
        itemId: stack.itemId,
        qty: stack.qty,
        noted: Boolean(stack.noted),
        unitValue,
      });
      return;
    }

    if (def?.stackable || stack.noted) {
      dropCandidates.push({
        itemId: stack.itemId,
        qty: stack.qty,
        noted: Boolean(stack.noted),
        unitValue,
      });
    } else {
      for (let i = 0; i < stack.qty; i++) {
        dropCandidates.push({
          itemId: stack.itemId,
          qty: 1,
          noted: false,
          unitValue,
        });
      }
    }
  };

  for (const s of player.inventory) pushStack(s);
  for (const s of Object.values(player.equipment)) pushStack(s);

  dropCandidates.sort((a, b) => b.unitValue - a.unitValue);

  const kept: ItemStack[] = [];
  const lost: ItemStack[] = [];

  for (const u of untradeables) {
    kept.push({ itemId: u.itemId, qty: u.qty, noted: u.noted });
  }

  let remainingKeep = keepCount;
  for (const entry of dropCandidates) {
    if (remainingKeep > 0) {
      kept.push({ itemId: entry.itemId, qty: 1, noted: entry.noted });
      remainingKeep--;
      if (entry.qty > 1) {
        lost.push({
          itemId: entry.itemId,
          qty: entry.qty - 1,
          noted: entry.noted,
        });
      }
    } else {
      lost.push({
        itemId: entry.itemId,
        qty: entry.qty,
        noted: entry.noted,
      });
    }
  }

  let riskValueGp = 0;
  for (const l of lost) {
    riskValueGp += (ITEMS_BY_ID[l.itemId]?.value ?? 0) * l.qty;
  }

  const goesToGravestone = !isSafeArea && !isPvp && wildernessLevel === 0;
  const gravestoneFeeGp = isSafeArea ? 0 : computeLostStacksGravestoneFee(lost);

  return {
    skulled,
    protectItem,
    wildernessLevel,
    kept,
    lost,
    riskValueGp,
    gravestoneFeeGp,
    isSafeArea,
    goesToGravestone,
  };
}

export function startPlayerDeath(
  world: WorldHost,
  player: ServerPlayer,
  explicitKillerPlayerId?: number | null
): void {
  if (player.dead) return;
  if (player.godMode) {
    player.currentHp = player.skills.hitpoints.level;
    player.skills.hitpoints.boostedLevel = player.currentHp;
    player.dead = false;
    return;
  }
  // Atomically cancel any active trade & close economy modals BEFORE locking the dying player!
  if (player.activeTradeId) {
    cancelPlayerTrade(world, player, 'Trade cancelled.');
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
  const deathX = player.x;
  const deathZ = player.z;
  const deathPlane = player.plane;
  const safeDeath = isSafeDeathArea(player);
  const wildyLevel = getWildernessLevel(deathX, deathZ, deathPlane);

  // Snapshot killer attribution, skull, and Protect Item prayer at tick 0 of death BEFORE clearing combat/prayers!
  const killerPlayerId =
    explicitKillerPlayerId ?? resolvePvpKillerId(world, player.id);
  const isWildyPvpDeath = Boolean(
    killerPlayerId && killerPlayerId !== player.id && wildyLevel > 0
  );
  const skulled = isPlayerSkulled(world, player);
  const protectItem = Boolean(
    getCachedPrayerMultipliers(player.activePrayers).protectItem
  );

  // Stage 1 (tick 0 of death):
  // Lock player actions/movement/item mutations while KEEPING equipment & visuals intact during
  // the 4-tick (2.4s) death collapse animation! Gravestone / PvP drops finalize atomically at
  // `deathTick` (or immediately on disconnect/shutdown) via `finalizePlayerDeath`!
  pendingDeaths.set(player.id, {
    deathPlane,
    deathX,
    deathZ,
    safeDeath,
    wildyLevel,
    killerPlayerId,
    isWildyPvpDeath,
    skulled,
    protectItem,
  });

  player.dead = true;
  player.currentHp = 0;
  player.skills.hitpoints.boostedLevel = 0;
  player.deathTick = world.tick + 4;
  world.clearPlayerActions(player, false);
  player.path = [];
  player.pendingTeleport = null;

  clearPlayerPoison(player.id);
  clearPlayerPvpDamage(player.id);
  clearAllPrayers(world, player);
  player.specArmed = false;
  player.protectionDisabledUntilTick = 0;
  player.combatTargetKind = null;
  player.combatTargetId = null;
  player.lastAttackerNpcId = null;

  world.playPlayerAnim(player, 'death', 4);
  world.broadcastSfx(deathPlane, deathX, deathZ, 'player_death', 16);
  world.addChat(player, 'Oh dear, you are dead!', 'alert');
  world.sendSkills(player);
  player.dirty = true;
}

/**
 * Stage 2 (deathTick / respawn tick, or disconnect/shutdown while `player.dead === true`):
 * Atomically & idempotently computes kept-on-death vs lost items using the tick-0 snapshot,
 * strips lost equipment/inventory, spawns the 3D Gravestone or Wilderness PvP loot on the
 * exact death tile, and clears death-scoped combat flags — right as the collapsed body vanishes!
 */
export function finalizePlayerDeath(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const pending = pendingDeaths.get(player.id);
  if (!pending) return false;
  pendingDeaths.delete(player.id);

  const {
    deathPlane,
    deathX,
    deathZ,
    safeDeath,
    wildyLevel,
    killerPlayerId,
    isWildyPvpDeath,
    skulled,
    protectItem,
  } = pending;

  if (safeDeath) {
    world.addChat(
      player,
      'You died in a safe area and kept all of your items.',
      'game'
    );
  } else if (!player.ephemeral) {
    // Authentic OSRS death rules:
    // - Wilderness PvP death: skulled ? 0 : 3 (+1 Protect Item) kept, rest dropped for killer!
    // - Standard PvM death (everywhere else): 3 (+1 Protect Item) + untradeables kept, rest -> 15:00 Gravestone!
    const deathCalc = computeItemsKeptOnDeath(world, player, {
      pvpDeath: isWildyPvpDeath,
      skulledOverride: skulled,
      protectItemOverride: protectItem,
      safeAreaOverride: safeDeath,
      wildernessLevelOverride: wildyLevel,
    });

    for (let i = 0; i < player.inventory.length; i++) {
      player.inventory[i] = null;
    }
    player.equipment = {};

    for (const k of deathCalc.kept) {
      world.giveItem(player, k.itemId, k.qty, {
        noted: k.noted,
        dropIfFull: true,
      });
    }

    if (isWildyPvpDeath && killerPlayerId) {
      // Classic OSRS Wilderness PK Loot drops directly for the winning PKer!
      world.addGroundItem('bones', 1, deathPlane, deathX, deathZ, {
        ownerPlayerId: killerPlayerId,
        publicTicks: 100,
        despawnTicks: 200,
      });
      for (const d of deathCalc.lost) {
        world.addGroundItem(d.itemId, d.qty, deathPlane, deathX, deathZ, {
          ownerPlayerId: killerPlayerId,
          noted: d.noted,
          publicTicks: 100,
          despawnTicks: 200,
        });
      }
      const killer = world.getPlayerById(killerPlayerId);
      if (killer) {
        world.addChat(
          killer,
          `You have defeated ${player.displayName}!`,
          'milestone'
        );
      }
    } else if (deathCalc.lost.length > 0) {
      // Authentic OSRS PvM Gravestone (15:00 online timer, persisted in SQLite, auto-transfers to Death's Office on expiry!)
      createOrMergePlayerGravestone(
        world,
        player,
        deathPlane,
        deathX,
        deathZ,
        deathCalc.lost
      );
    }
  }

  // Clear Wilderness PK Skull, Tele Block, Poison, PvP damage history, and stat boosts!
  clearPlayerSkull(player);
  clearPlayerTeleBlock(player.id, player);
  clearPlayerPoison(player.id);
  clearPlayerPvpDamage(player.id);
  for (const skillId of SKILL_IDS) {
    if (skillId !== 'hitpoints') {
      player.skills[skillId].boostedLevel = player.skills[skillId].level;
    }
  }
  player.specArmed = false;
  player.protectionDisabledUntilTick = 0;
  player.combatTargetKind = null;
  player.combatTargetId = null;
  player.lastAttackerNpcId = null;
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendEquipment(player);
  world.savePlayerDirty(player, true);
  return true;
}

function finishPlayerRespawn(world: WorldHost, player: ServerPlayer): void {
  finalizePlayerDeath(world, player);
  player.currentHp = player.skills.hitpoints.level;
  player.skills.hitpoints.boostedLevel = player.currentHp;
  player.currentPrayer = player.skills.prayer.level;
  player.skills.prayer.boostedLevel = player.currentPrayer;
  player.runEnergy = MAX_RUN_ENERGY;
  player.specialEnergy = MAX_SPEC_ENERGY;
  player.attackDelay = 0;
  player.eatDelay = 0;
  player.potionDelay = 0;
  player.actionDelay = 0;
  player.stunUntilTick = 0;
  player.bindUntilTick = 0;
  player.inCombatUntilTick = 0;
  player.dead = false;

  if (player.tutorialStep < 25) {
    world.teleportPlayer(
      player,
      TUTORIAL_ANCHORS.combatInstructor.plane,
      TUTORIAL_ANCHORS.combatInstructor.x,
      TUTORIAL_ANCHORS.combatInstructor.z
    );
  } else {
    world.teleportPlayer(
      player,
      LUMBRIDGE_SPAWN.plane,
      LUMBRIDGE_SPAWN.x,
      LUMBRIDGE_SPAWN.z
    );
  }

  world.sendSkills(player);
  world.sendPrayers(player);
  world.savePlayerDirty(player, true);
}

/**
 * Applies damage from an NPC (or player) to a player, enforcing Protection Prayers,
 * Auto-Retaliate, hitsplats, and death!
 */
export function applyDamageToPlayer(
  world: WorldHost,
  player: ServerPlayer,
  rawDamage: number,
  style: 'melee' | 'ranged' | 'magic',
  attackerIsPlayer: boolean,
  attackerNpcId?: number,
  attackerPlayerId?: number,
  bypassProtection = false
): number {
  if (player.dead) return 0;

  const finalDamage = bypassProtection
    ? Math.max(0, Math.floor(rawDamage))
    : applyProtectionPrayerDamage(
        rawDamage,
        style,
        player.activePrayers,
        attackerIsPlayer
      );

  const hitType: HitsplatType =
    finalDamage > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS;

  player.currentHp = Math.max(0, player.currentHp - finalDamage);
  player.skills.hitpoints.boostedLevel = player.currentHp;
  player.inCombatUntilTick = world.tick + 17;
  if (attackerNpcId !== undefined) {
    player.lastAttackerNpcId = attackerNpcId;
    recordPlayerAttackedBy(world, player.id, 'npc', attackerNpcId);
  } else if (attackerIsPlayer && attackerPlayerId !== undefined) {
    recordPlayerAttackedBy(world, player.id, 'player', attackerPlayerId);
    recordPlayerPvpDamage(world, player.id, attackerPlayerId, finalDamage);
  }

  world.queueHitsplat(
    {
      targetKind: 0,
      targetId: player.id,
      damage: finalDamage,
      hitType,
    },
    player.plane,
    player.x,
    player.z
  );

  playPlayerBlockAnim(world, player, 2);
  world.broadcastSfx(
    player.plane,
    player.x,
    player.z,
    finalDamage > 0 ? 'hit' : 'block',
    12
  );

  // Authentic Auto-Retaliate (PvM AND PvP!): if idle (not already fighting or walking away), fight back!
  if (
    player.autoRetaliate &&
    !player.combatTargetId &&
    player.path.length === 0 &&
    player.currentHp > 0
  ) {
    if (attackerNpcId !== undefined) {
      const npc = world.getNpcById(attackerNpcId);
      if (npc && !npc.dead && npc.plane === player.plane) {
        player.combatTargetKind = 'npc';
        player.combatTargetId = attackerNpcId;
      }
    } else if (attackerIsPlayer && attackerPlayerId !== undefined) {
      const att = world.getPlayerById(attackerPlayerId);
      if (att && !att.dead && att.plane === player.plane) {
        player.combatTargetKind = 'player';
        player.combatTargetId = attackerPlayerId;
      }
    }
  }

  world.sendSkills(player);
  player.dirty = true;

  if (player.currentHp <= 0) {
    startPlayerDeath(world, player, attackerIsPlayer ? attackerPlayerId : null);
  } else {
    // Authentic Ring of Recoil: reflects minor damage back to attacker
    if (
      finalDamage > 0 &&
      !attackerIsPlayer &&
      attackerNpcId !== undefined &&
      player.equipment.ring?.itemId === 'ring_of_recoil'
    ) {
      const attackerNpc = world.getNpcById(attackerNpcId);
      if (attackerNpc && !attackerNpc.dead && attackerNpc.hp > 1) {
        const recoil = Math.min(
          attackerNpc.hp - 1,
          1 + Math.floor(finalDamage * 0.1)
        );
        if (recoil > 0) {
          attackerNpc.hp -= recoil;
          world.queueHitsplat(
            {
              targetKind: 1,
              targetId: attackerNpc.id,
              damage: recoil,
              hitType: HitsplatKind.DAMAGE,
            },
            attackerNpc.plane,
            attackerNpc.x,
            attackerNpc.z
          );
        }
      }
    }

    // Authentic Ring of Life: saves player at <=10% HP (Wilderness <= 20 AND NOT Tele Blocked!)
    const maxHp = player.skills.hitpoints.level;
    if (
      player.equipment.ring?.itemId === 'ring_of_life' &&
      player.currentHp <= Math.max(1, Math.floor(maxHp * 0.1)) &&
      getWildernessLevel(player.x, player.z, player.plane) <= 20 &&
      !isPlayerTeleblocked(world, player)
    ) {
      delete player.equipment.ring;
      player.metaVersion++;
      world.clearPlayerActions(player, false);
      world.teleportPlayer(
        player,
        LUMBRIDGE_SPAWN.plane,
        LUMBRIDGE_SPAWN.x,
        LUMBRIDGE_SPAWN.z
      );
      world.sendEquipment(player);
      world.sendSfx(player, 'teleport');
      world.addChat(
        player,
        'Your Ring of Life saves you and teleports you to Lumbridge before shattering!',
        'alert'
      );
      world.savePlayerDirty(player, true);
    }
  }

  return finalDamage;
}

// ============================================================================
// PLAYER MELEE & RANGED ATTACK EXECUTION
// ============================================================================

function grantMeleeXp(
  world: WorldHost,
  player: ServerPlayer,
  damage: number
): void {
  if (damage <= 0) return;
  if (player.combatStyle === 'accurate') {
    world.grantXp(player, 'attack', 4 * damage);
  } else if (player.combatStyle === 'aggressive') {
    world.grantXp(player, 'strength', 4 * damage);
  } else if (player.combatStyle === 'defensive') {
    world.grantXp(player, 'defence', 4 * damage);
  } else {
    // Controlled: exact 4/3 XP per damage to Attack, Strength, and Defence
    world.grantXp(player, 'attack', (4 / 3) * damage);
    world.grantXp(player, 'strength', (4 / 3) * damage);
    world.grantXp(player, 'defence', (4 / 3) * damage);
  }
  world.grantXp(player, 'hitpoints', (4 / 3) * damage);
}

function executeMeleeSwing(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  onNpcKilled: OnNpcKilledHandler
): void {
  const singleWay = canPlayerEngageNpcCombat(world, player, npc);
  if (!singleWay.allowed) {
    if (singleWay.reason) world.addChat(player, singleWay.reason);
    player.combatTargetKind = null;
    player.combatTargetId = null;
    return;
  }
  recordNpcAttackedBy(world, npc.id, player.id);

  const weapon = getEquippedWeapon(player);
  const bonuses = getCachedEquipmentBonuses(player);
  const prayerMult = getCachedPrayerMultipliers(player.activePrayers);

  const meleeType = resolveMeleeAttackType(weapon, player.combatStyle);
  const styleAtkBonus =
    player.combatStyle === 'accurate'
      ? 3
      : player.combatStyle === 'controlled'
        ? 1
        : 0;
  const styleStrBonus =
    player.combatStyle === 'aggressive'
      ? 3
      : player.combatStyle === 'controlled'
        ? 1
        : 0;

  const effAtk =
    Math.floor(player.skills.attack.boostedLevel * prayerMult.atk) +
    styleAtkBonus +
    8;
  const effStr =
    Math.floor(player.skills.strength.boostedLevel * prayerMult.str) +
    styleStrBonus +
    8;

  const equipStyleAtk =
    meleeType === 'stab'
      ? bonuses.stabAtk
      : meleeType === 'slash'
        ? bonuses.slashAtk
        : bonuses.crushAtk;

  const baseAttackRoll = effAtk * (equipStyleAtk + 64);
  const baseMaxHit = calcMeleeOrRangedMaxHit(effStr, bonuses.meleeStr);

  // Count Draynor Garlic weaken (-4 Atk/Str/Def)
  const garlicPenalty =
    npc.archetype.typeId === 'count_draynor' &&
    world.countItem(player, 'garlic') > 0
      ? 4
      : 0;
  const npcDefLvl = Math.max(1, npc.currentDefence - garlicPenalty);

  // Check armed Special Attack
  let useSpec = false;
  let hitsCount: 1 | 2 = 1;
  let accMult = 1.0;
  let dmgMult = 1.0;
  let defStyleOverride: 'stab' | 'slash' | 'crush' = meleeType;

  const authSpec = getAuthenticSpecialAttack(weapon);
  if (player.specArmed && authSpec) {
    const spec = authSpec;
    if (player.specialEnergy >= spec.energyCost) {
      player.specialEnergy -= spec.energyCost;
      player.specArmed = false;
      useSpec = true;
      hitsCount = spec.hits;
      accMult = spec.accuracyMult;
      dmgMult = spec.damageMult;
      if (spec.id === 'puncture') {
        defStyleOverride = 'slash'; // Authentic DDS rolls against Slash defence!
      }
      world.addChat(player, `You unleash ${spec.name}!`);
    } else {
      player.specArmed = false;
      world.addChat(player, 'You do not have enough special attack energy.');
    }
  }

  // Authentic Silverlight demon-bane bonus (+60% accuracy & +60% damage vs demons & Delrith!)
  if (weapon?.id === 'silverlight' && DEMON_NPC_TYPES.has(npc.archetype.typeId)) {
    accMult *= 1.6;
    dmgMult *= 1.6;
  }

  // Authentic Slayer Helmet / Black Mask +15% accuracy & damage bonus on active Slayer task!
  const slayerMult = getSlayerDamageMultiplier(player, npc);
  if (slayerMult > 1.0) {
    accMult *= slayerMult;
    dmgMult *= slayerMult;
  }

  const rawNpcStyleDef =
    defStyleOverride === 'stab'
      ? npc.archetype.stabDef
      : defStyleOverride === 'slash'
        ? npc.archetype.slashDef
        : npc.archetype.crushDef;
  // Authentic OSRS Level-3 Giant Rat has -21 defence bonuses (matching Chickens/Cows/Goblins)
  const isTutorialRat =
    player.tutorialStep < 25 && npc.archetype.typeId === 'giant_rat';
  const npcStyleDef =
    npc.archetype.typeId === 'giant_rat'
      ? Math.min(rawNpcStyleDef, -21)
      : rawNpcStyleDef;

  const bypassProt = shouldBonusAttackBypassProtection(player, weapon);
  const bonusMaxMult = getBonusMaxHitMultiplier(player, weapon);
  const npcDefRoll = bypassProt
    ? 0
    : ((isTutorialRat ? 1 : npcDefLvl) + 9) * (npcStyleDef + 64);
  const finalAttackRoll = Math.floor(baseAttackRoll * accMult);
  const finalMaxHit = Math.max(1, Math.floor(baseMaxHit * dmgMult * bonusMaxMult));
  const hitChance = bypassProt ? 1.0 : calcHitChance(finalAttackRoll, npcDefRoll);

  const closest = getClosestNpcTile(player.x, player.z, npc);
  world.faceTile(player, closest.x, closest.z);
  world.playPlayerAnim(
    player,
    useSpec ? 'spec_attack' : animForMeleeType(meleeType),
    useSpec ? 3 : 2
  );
  const isClawsFourHit = Boolean(useSpec && authSpec?.id === 'slice_and_dice');
  if (!isClawsFourHit) {
    world.broadcastSfx(
      player.plane,
      player.x,
      player.z,
      useSpec ? resolveSpecSfx(authSpec?.id) : 'sword_slash',
      14
    );
  }

  setNpcLastHitStyle(npc.id, 'melee');
  let totalDealt = 0;

  if (isClawsFourHit) {
    const res = executeDragonClawsSpec(world, player, 'npc', npc, hitChance, finalMaxHit, 1.0);
    totalDealt = res.totalDamage;
    if (totalDealt > 0) {
      grantMeleeXp(world, player, totalDealt);
    }
    if (npc.hp <= 0 && !npc.dead) {
      npc.dead = true;
      npc.combatTargetPlayerId = null;
      npc.respawnAtTick = world.tick + npc.archetype.respawnTicks;
      world.playNpcAnim(npc, 'death', 3);
      world.broadcastSfx(npc.plane, npc.x, npc.z, 'npc_death', 14);
      onNpcKilled(world, player, npc);
      player.combatTargetKind = null;
      player.combatTargetId = null;
    }
  } else {
  for (let h = 0; h < hitsCount; h++) {
    if (npc.dead) break;
    const hitLanded = Math.random() < hitChance;
    let dmg = hitLanded
      ? isTutorialRat
        ? Math.max(1, Math.floor(Math.random() * (finalMaxHit + 1)))
        : Math.floor(Math.random() * (finalMaxHit + 1))
      : 0;

    // Count Draynor killing blow check (requires Stake + Hammer)
    let needsStake = false;
    if (
      npc.archetype.typeId === 'count_draynor' &&
      dmg >= npc.hp &&
      (world.countItem(player, 'stake') < 1 ||
        world.countItem(player, 'hammer') < 1)
    ) {
      dmg = Math.max(0, npc.hp - 1);
      needsStake = true;
    }

    // Delrith killing blow check (requires wielding Silverlight!)
    let needsSilverlight = false;
    if (
      npc.archetype.typeId === 'delrith' &&
      dmg >= npc.hp &&
      weapon?.id !== 'silverlight'
    ) {
      dmg = Math.max(0, npc.hp - 1);
      needsSilverlight = true;
    }

    const actual = Math.min(npc.hp, dmg);
    npc.hp = Math.max(0, npc.hp - actual);
    totalDealt += actual;

    const hitType: HitsplatType =
      actual === 0
        ? HitsplatKind.MISS
        : actual === finalMaxHit && finalMaxHit >= 2
          ? HitsplatKind.MAX
          : HitsplatKind.DAMAGE;

    world.queueHitsplat(
      {
        targetKind: 1,
        targetId: npc.id,
        damage: actual,
        hitType,
      },
      npc.plane,
      npc.x,
      npc.z
    );

    if (actual > 0) {
      npc.damageContributors.set(
        player.id,
        (npc.damageContributors.get(player.id) ?? 0) + actual
      );
      grantMeleeXp(world, player, actual);
    }

    if (needsStake) {
      world.addChat(
        player,
        'Count Draynor laughs! You need a Stake and Hammer to drive through his heart!'
      );
    }
    if (needsSilverlight) {
      world.addChat(
        player,
        'Delrith shrugs off the blow! Only the sacred blade Silverlight can banish Delrith!'
      );
    }

    if (npc.hp <= 0) {
      npc.dead = true;
      npc.combatTargetPlayerId = null;
      npc.respawnAtTick = world.tick + npc.archetype.respawnTicks;
      world.playNpcAnim(npc, 'death', 3);
      world.broadcastSfx(npc.plane, npc.x, npc.z, 'npc_death', 14);
      onNpcKilled(world, player, npc);
      player.combatTargetKind = null;
      player.combatTargetId = null;
      break;
    }
  }
  }

  applyBonusSpecialAndSetPostHit(
    world,
    player,
    'npc',
    npc,
    weapon,
    useSpec ? authSpec : undefined,
    totalDealt
  );
  applyWave6SpecialPostHit(
    world,
    player,
    'npc',
    npc,
    weapon,
    useSpec ? authSpec : undefined,
    totalDealt
  );

  if (!npc.dead) {
    npc.inCombatUntilTick = world.tick + 17;
    if (npc.combatTargetPlayerId === null) {
      npc.combatTargetPlayerId = player.id;
    }
    if (totalDealt > 0) {
      world.broadcastSfx(npc.plane, npc.x, npc.z, 'hit', 12);
      onBonusNpcDamaged(world, npc, player, totalDealt);
    }
  }

  player.attackDelay = getWeaponAttackSpeed(weapon);
  player.inCombatUntilTick = world.tick + 17;
  player.dirty = true;
}

function executeRangedShot(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  weapon: ItemDef
): void {
  const singleWay = canPlayerEngageNpcCombat(world, player, npc);
  if (!singleWay.allowed) {
    if (singleWay.reason) world.addChat(player, singleWay.reason);
    player.combatTargetKind = null;
    player.combatTargetId = null;
    return;
  }

  const ammo = player.equipment.ammo;
  if (!ammo || ammo.qty < 1) {
    world.addChat(player, 'There is no ammo left in your quiver.');
    player.combatTargetKind = null;
    player.combatTargetId = null;
    return;
  }

  const ammoCheck = canBowFireAmmo(weapon, ammo.itemId);
  if (!ammoCheck.ok) {
    if (ammoCheck.reason) world.addChat(player, ammoCheck.reason);
    player.combatTargetKind = null;
    player.combatTargetId = null;
    return;
  }
  recordNpcAttackedBy(world, npc.id, player.id);

  // Tutorial Island Step 20: enforce shooting Giant Rat from OUTSIDE the cage!
  const ratCageMinX = TUTORIAL_ANCHORS.ratGate.x - 4;
  const ratCageMaxX = TUTORIAL_ANCHORS.ratGate.x + 6;
  const ratCageMinZ = TUTORIAL_ANCHORS.ratGate.z;
  const ratCageMaxZ = TUTORIAL_ANCHORS.ratGate.z + 8;
  if (
    player.tutorialStep === 20 &&
    npc.archetype.typeId === 'giant_rat' &&
    player.x >= ratCageMinX &&
    player.x <= ratCageMaxX &&
    player.z >= ratCageMinZ &&
    player.z <= ratCageMaxZ
  ) {
    world.addChat(
      player,
      'Step outside the rat cage and shoot a Giant Rat across the bars using Ranged!'
    );
    player.combatTargetKind = null;
    player.combatTargetId = null;
    return;
  }

  let useSnapshot = false;
  let useDarkBowSpec = false;
  let shots = weapon.id === 'dark_bow' && ammo.qty >= 2 ? 2 : 1;
  let accMult = 1.0;
  let rangedDmgMult = 1.0;
  let minArrowDmg = 0;

  const authRangedSpec = getAuthenticSpecialAttack(weapon);
  if (
    player.specArmed &&
    (authRangedSpec?.id === 'snapshot' || authRangedSpec?.id === 'descent_of_darkness')
  ) {
    if (
      player.specialEnergy >= authRangedSpec.energyCost &&
      ammo.qty >= 2
    ) {
      player.specialEnergy -= authRangedSpec.energyCost;
      player.specArmed = false;
      shots = 2;
      accMult = authRangedSpec.accuracyMult;
      if (authRangedSpec.id === 'snapshot') {
        useSnapshot = true;
        world.addChat(player, 'You fire a rapid Snapshot!');
      } else {
        useDarkBowSpec = true;
        rangedDmgMult = ammo.itemId === 'dragon_arrows' ? 1.5 : 1.3;
        minArrowDmg = getDarkBowSpecMinHit(ammo.itemId);
        world.addChat(player, 'You unleash Descent of Darkness!');
      }
    } else {
      player.specArmed = false;
      world.addChat(
        player,
        ammo.qty < 2
          ? `You need at least 2 arrows for ${authRangedSpec.name}.`
          : 'You do not have enough special attack energy.'
      );
    }
  }

  const slayerRangedMult = getSlayerDamageMultiplier(player, npc);
  if (slayerRangedMult > 1.0) {
    accMult *= slayerRangedMult;
    rangedDmgMult *= slayerRangedMult;
  }

  const bonuses = getCachedEquipmentBonuses(player);
  const prayerMult = getCachedPrayerMultipliers(player.activePrayers);
  const styleBonus = player.combatStyle === 'accurate' ? 3 : 0;

  const effRng =
    Math.floor(player.skills.ranged.boostedLevel * prayerMult.rng) +
    styleBonus +
    8;
  const bypassRanged = shouldBonusAttackBypassProtection(player, weapon);
  const attackRoll = Math.floor(effRng * (bonuses.rangedAtk + 64) * accMult);
  const maxHit = Math.max(
    1,
    Math.floor(
      calcMeleeOrRangedMaxHit(effRng, bonuses.rangedStr) *
        rangedDmgMult *
        (bypassRanged ? 1.15 : 1.0)
    )
  );

  const garlicPenalty =
    npc.archetype.typeId === 'count_draynor' &&
    world.countItem(player, 'garlic') > 0
      ? 4
      : 0;
  const isTutorialRat =
    player.tutorialStep < 25 && npc.archetype.typeId === 'giant_rat';
  const npcDefLvl = Math.max(1, npc.currentDefence - garlicPenalty);
  const npcRangedDef =
    npc.archetype.typeId === 'giant_rat'
      ? Math.min(npc.archetype.rangedDef, -21)
      : npc.archetype.rangedDef;
  const npcDefRoll = bypassRanged
    ? 0
    : ((isTutorialRat ? 1 : npcDefLvl) + 9) * (npcRangedDef + 64);
  const hitChance = bypassRanged ? 1.0 : calcHitChance(attackRoll, npcDefRoll);

  const closest = getClosestNpcTile(player.x, player.z, npc);
  const dist = Math.max(
    Math.abs(player.x - closest.x),
    Math.abs(player.z - closest.z)
  );
  const baseImpactDelay = 1 + Math.floor((3 + dist) / 6);

  world.faceTile(player, closest.x, closest.z);
  world.playPlayerAnim(
    player,
    'attack_bow',
    useSnapshot || useDarkBowSpec ? 3 : 2
  );
  world.broadcastSfx(
    player.plane,
    player.x,
    player.z,
    useSnapshot || useDarkBowSpec ? resolveSpecSfx(authRangedSpec?.id) : 'bow_shoot',
    16
  );

  setNpcLastHitStyle(npc.id, 'ranged');

  const arrowItemId = ammo.itemId;
  // Deduct arrows from quiver
  ammo.qty -= shots;
  if (ammo.qty <= 0) {
    delete player.equipment.ammo;
  }
  world.sendEquipment(player);

  let projectedRemainingHp = npc.hp;
  const hasStakeAndHammer =
    world.countItem(player, 'stake') >= 1 &&
    world.countItem(player, 'hammer') >= 1;

  for (let s = 0; s < shots; s++) {
    const impactDelay = baseImpactDelay + s;
    const hitLanded = Math.random() < hitChance;
    let damage = hitLanded
      ? isTutorialRat
        ? Math.max(1, Math.floor(Math.random() * (maxHit + 1)))
        : Math.max(minArrowDmg, Math.floor(Math.random() * (maxHit + 1)))
      : minArrowDmg;

    let blockedByVampyre = false;
    if (
      npc.archetype.typeId === 'count_draynor' &&
      damage >= projectedRemainingHp &&
      !hasStakeAndHammer
    ) {
      damage = Math.max(0, projectedRemainingHp - 1);
      blockedByVampyre = true;
    }
    projectedRemainingHp = Math.max(0, projectedRemainingHp - damage);

    const hitType: HitsplatType =
      damage === 0
        ? HitsplatKind.MISS
        : damage === maxHit && maxHit >= 2
          ? HitsplatKind.MAX
          : HitsplatKind.DAMAGE;

    const xpAwards: { skill: SkillId; xp: number }[] = [];
    if (damage > 0) {
      if (player.combatStyle === 'longrange') {
        xpAwards.push({ skill: 'ranged', xp: 2 * damage });
        xpAwards.push({ skill: 'defence', xp: 2 * damage });
      } else {
        xpAwards.push({ skill: 'ranged', xp: 4 * damage });
      }
      xpAwards.push({ skill: 'hitpoints', xp: (4 / 3) * damage });
    }

    // 72% authentic OSRS arrow recovery at target tile!
    const recoverArrow = Math.random() < 0.72;

    world.queueProjectile({
      srcX: player.x,
      srcZ: player.z,
      dstX: closest.x,
      dstZ: closest.z,
      plane: player.plane,
      kind: ProjectileKind.ARROW,
      ticks: impactDelay,
    });

    world.scheduleProjectileImpact({
      impactTick: world.tick + impactDelay,
      attackerKind: 'player',
      attackerId: player.id,
      targetKind: 'npc',
      targetId: npc.id,
      plane: player.plane,
      style: 'ranged',
      damage,
      hitType,
      arrowItemId: recoverArrow ? arrowItemId : undefined,
      dropArrowX: recoverArrow ? closest.x : undefined,
      dropArrowZ: recoverArrow ? closest.z : undefined,
      xpAwards,
      onLand: () => {
        if (blockedByVampyre) {
          world.addChat(
            player,
            'Count Draynor shrugs off the arrow! You need a Stake and Hammer to finish him!'
          );
        }
        if (damage > 0 && !npc.dead) {
          onBonusNpcDamaged(world, npc, player, damage);
        }
      },
    });
  }

  const baseSpeed = getWeaponAttackSpeed(weapon);
  const rapidSpeed =
    player.combatStyle === 'rapid' ? Math.max(2, baseSpeed - 1) : baseSpeed;
  player.attackDelay = useSnapshot ? Math.max(2, rapidSpeed - 1) : rapidSpeed;
  player.inCombatUntilTick = world.tick + 17;
  player.dirty = true;
}

// ============================================================================
// WILDERNESS PVP RULES & PLAYER-VS-PLAYER COMBAT
// ============================================================================

export function canAttackPlayerInWilderness(
  attacker: ServerPlayer,
  defender: ServerPlayer
): { allowed: boolean; reason?: string } {
  if (attacker.id === defender.id) {
    return { allowed: false, reason: 'You cannot attack yourself.' };
  }
  if (attacker.tutorialStep < 25 || defender.tutorialStep < 25) {
    return {
      allowed: false,
      reason: 'You cannot attack players on Tutorial Island.',
    };
  }
  if (attacker.plane !== defender.plane || defender.dead) {
    return { allowed: false, reason: 'Target is not available.' };
  }
  const wA = getWildernessLevel(attacker.x, attacker.z, attacker.plane);
  const wD = getWildernessLevel(defender.x, defender.z, defender.plane);
  if (wA <= 0 || wD <= 0) {
    return {
      allowed: false,
      reason: 'You can only attack other players inside the Wilderness!',
    };
  }
  const effectiveWildy = Math.min(wA, wD);
  const delta = Math.abs(attacker.combatLevel - defender.combatLevel);
  if (delta > effectiveWildy) {
    return {
      allowed: false,
      reason: `Your level difference (${delta}) is too great for Wilderness level ${effectiveWildy}. Move deeper into the Wilderness!`,
    };
  }
  return { allowed: true };
}

export function startPlayerPvpAttack(
  world: WorldHost,
  attacker: ServerPlayer,
  targetPlayerId: number
): boolean {
  if (attacker.dead || world.tick < attacker.stunUntilTick) return false;
  if (!isValidPositiveInt32(targetPlayerId)) return false;
  const defender = world.getPlayerById(targetPlayerId);
  if (!defender) return false;

  const check = canAttackPlayerInWilderness(attacker, defender);
  if (!check.allowed) {
    if (check.reason) world.addChat(attacker, check.reason);
    return false;
  }

  const dist = Math.max(
    Math.abs(attacker.x - defender.x),
    Math.abs(attacker.z - defender.z)
  );
  if (dist > MAX_COMBAT_PACKET_DIST) {
    world.addChat(attacker, 'That player is too far away.');
    return false;
  }

  const singleCheck = canPlayerEngagePlayerCombat(world, attacker, defender);
  if (!singleCheck.allowed) {
    if (singleCheck.reason) world.addChat(attacker, singleCheck.reason);
    return false;
  }

  world.clearPlayerActions(attacker, true);
  attacker.combatTargetKind = 'player';
  attacker.combatTargetId = defender.id;
  attacker.manualCastSpell = null;
  return true;
}

function tickPlayerVsPlayerCombat(
  world: WorldHost,
  attacker: ServerPlayer,
  defender: ServerPlayer
): void {
  const check = canAttackPlayerInWilderness(attacker, defender);
  if (!check.allowed) {
    if (check.reason) world.addChat(attacker, check.reason);
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
    attacker.manualCastSpell = null;
    return;
  }

  const singleWay = canPlayerEngagePlayerCombat(world, attacker, defender);
  if (!singleWay.allowed) {
    if (singleWay.reason) world.addChat(attacker, singleWay.reason);
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
    attacker.manualCastSpell = null;
    return;
  }

  const chebyshevDist = Math.max(
    Math.abs(attacker.x - defender.x),
    Math.abs(attacker.z - defender.z)
  );

  // 1. Magic PvP (manual cast / autocast) — supports Strike/Bolt/Blast/Bind/Snare/Curse/Tele Block!
  const activeSpell = attacker.manualCastSpell ?? attacker.autocastSpell;
  if (activeSpell) {
    const inRange =
      chebyshevDist <= 10 &&
      world.hasLineOfSight(
        attacker.plane,
        attacker.x,
        attacker.z,
        defender.x,
        defender.z
      );

    if (inRange) {
      attacker.path = [];
      if (attacker.attackDelay === 0) {
        const castOk = castCombatSpellOnPlayer(world, attacker, defender, activeSpell);
        if (!castOk && !attacker.autocastSpell) {
          attacker.combatTargetKind = null;
          attacker.combatTargetId = null;
        } else if (castOk && !attacker.autocastSpell) {
          attacker.combatTargetKind = null;
          attacker.combatTargetId = null;
        }
      }
    } else if (
      world.tick >= attacker.bindUntilTick &&
      shouldRequeueChasePath(attacker, 'player', defender.id, defender.x, defender.z, world.tick)
    ) {
      world.queuePathTo(attacker, defender.x, defender.z, { adjacent: true });
    }
    return;
  }

  const weapon = getEquippedWeapon(attacker);
  const manhattanDist =
    Math.abs(attacker.x - defender.x) + Math.abs(attacker.z - defender.z);

  if (isRangedWeapon(weapon) && weapon) {
    const baseRange = getRangedWeaponBaseRange(weapon);
    const attackRange =
      attacker.combatStyle === 'longrange'
        ? Math.min(10, baseRange + 2)
        : baseRange;
    const inRange =
      chebyshevDist <= attackRange &&
      world.hasLineOfSight(
        attacker.plane,
        attacker.x,
        attacker.z,
        defender.x,
        defender.z
      );

    if (!inRange) {
      if (world.tick >= attacker.bindUntilTick) {
        world.queuePathTo(attacker, defender.x, defender.z, { adjacent: true });
      }
      return;
    }

    attacker.path = [];
    if (attacker.attackDelay > 0) return;

    const ammo = attacker.equipment.ammo;
    if (!ammo || ammo.qty < 1) {
      world.addChat(attacker, 'There is no ammo left in your quiver.');
      attacker.combatTargetKind = null;
      attacker.combatTargetId = null;
      return;
    }
    const ammoCheck = canBowFireAmmo(weapon, ammo.itemId);
    if (!ammoCheck.ok) {
      if (ammoCheck.reason) world.addChat(attacker, ammoCheck.reason);
      attacker.combatTargetKind = null;
      attacker.combatTargetId = null;
      return;
    }

    // Apply Wilderness PK Skull if aggressor!
    applyWildernessSkullIfAggressor(world, attacker, defender);
    recordPlayerAttackedBy(world, defender.id, 'player', attacker.id);

    let shots = weapon.id === 'dark_bow' && ammo.qty >= 2 ? 2 : 1;
    let accMult = 1.0;
    let pvpRangedDmgMult = 1.0;
    let pvpMinArrowDmg = 0;
    let usedPvpRangedSpec = false;
    const authRangedSpec = getAuthenticSpecialAttack(weapon);
    if (
      attacker.specArmed &&
      (authRangedSpec?.id === 'snapshot' || authRangedSpec?.id === 'descent_of_darkness')
    ) {
      if (
        attacker.specialEnergy >= authRangedSpec.energyCost &&
        ammo.qty >= 2
      ) {
        attacker.specialEnergy -= authRangedSpec.energyCost;
        attacker.specArmed = false;
        usedPvpRangedSpec = true;
        shots = 2;
        accMult = authRangedSpec.accuracyMult;
        if (authRangedSpec.id === 'descent_of_darkness') {
          pvpRangedDmgMult = ammo.itemId === 'dragon_arrows' ? 1.5 : 1.3;
          pvpMinArrowDmg = getDarkBowSpecMinHit(ammo.itemId);
          world.addChat(attacker, 'You unleash Descent of Darkness!');
        } else {
          world.addChat(attacker, 'You fire a rapid Snapshot!');
        }
      } else {
        attacker.specArmed = false;
      }
    }

    const bonuses = getCachedEquipmentBonuses(attacker);
    const prayerMult = getCachedPrayerMultipliers(attacker.activePrayers);
    const styleBonus = attacker.combatStyle === 'accurate' ? 3 : 0;
    const effRng =
      Math.floor(attacker.skills.ranged.boostedLevel * prayerMult.rng) +
      styleBonus +
      8;
    const bypassPvpRanged = shouldBonusAttackBypassProtection(attacker, weapon);
    const attackRoll = Math.floor(effRng * (bonuses.rangedAtk + 64) * accMult);
    const maxHit = Math.max(
      1,
      Math.floor(
        calcMeleeOrRangedMaxHit(effRng, bonuses.rangedStr) *
          pvpRangedDmgMult *
          (bypassPvpRanged ? 1.15 : 1.0)
      )
    );
    const defRoll = bypassPvpRanged ? 0 : calcPlayerDefenceRoll(defender, 'ranged');
    const hitChance = bypassPvpRanged ? 1.0 : calcHitChance(attackRoll, defRoll);

    ammo.qty -= shots;
    if (ammo.qty <= 0) delete attacker.equipment.ammo;
    world.sendEquipment(attacker);

    world.faceTile(attacker, defender.x, defender.z);
    world.playPlayerAnim(attacker, 'attack_bow', usedPvpRangedSpec ? 3 : 2);
    world.broadcastSfx(
      attacker.plane,
      attacker.x,
      attacker.z,
      usedPvpRangedSpec ? resolveSpecSfx(authRangedSpec?.id) : 'bow_shoot',
      16
    );

    const impactDelay = 1 + Math.floor((3 + chebyshevDist) / 6);
    for (let s = 0; s < shots; s++) {
      const hit = Math.random() < hitChance;
      const rawDmg = hit
        ? Math.max(pvpMinArrowDmg, Math.floor(Math.random() * (maxHit + 1)))
        : pvpMinArrowDmg;
      const finalDmg = bypassPvpRanged
        ? rawDmg
        : applyProtectionPrayerDamage(
            rawDmg,
            'ranged',
            defender.activePrayers,
            true
          );
      world.queueProjectile({
        srcX: attacker.x,
        srcZ: attacker.z,
        dstX: defender.x,
        dstZ: defender.z,
        plane: attacker.plane,
        kind: ProjectileKind.ARROW,
        ticks: impactDelay + s,
      });
      world.scheduleProjectileImpact({
        impactTick: world.tick + impactDelay + s,
        attackerKind: 'player',
        attackerId: attacker.id,
        targetKind: 'player',
        targetId: defender.id,
        plane: attacker.plane,
        style: 'ranged',
        damage: finalDmg,
        hitType: finalDmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
        xpAwards:
          finalDmg > 0
            ? attacker.combatStyle === 'longrange'
              ? [
                  { skill: 'ranged', xp: 2 * finalDmg },
                  { skill: 'defence', xp: 2 * finalDmg },
                  { skill: 'hitpoints', xp: (4 / 3) * finalDmg },
                ]
              : [
                  { skill: 'ranged', xp: 4 * finalDmg },
                  { skill: 'hitpoints', xp: (4 / 3) * finalDmg },
                ]
            : undefined,
        onLand: () => {
          if (defender.dead) return;
          recordPlayerPvpDamage(world, defender.id, attacker.id, finalDmg);
          if (
            defender.autoRetaliate &&
            !defender.combatTargetId &&
            defender.path.length === 0 &&
            defender.currentHp > 0
          ) {
            defender.combatTargetKind = 'player';
            defender.combatTargetId = attacker.id;
          }
          if (defender.currentHp <= 0) {
            startPlayerDeath(world, defender, attacker.id);
          }
        },
      });
    }

    const baseSpeed = getWeaponAttackSpeed(weapon);
    attacker.attackDelay =
      attacker.combatStyle === 'rapid' ? Math.max(2, baseSpeed - 1) : baseSpeed;
    attacker.inCombatUntilTick = world.tick + 17;
    defender.inCombatUntilTick = world.tick + 17;
    attacker.dirty = true;
    return;
  }

  // Melee PvP: anti-stacking step-off if overlapping
  if (attacker.x === defender.x && attacker.z === defender.z) {
    if (world.tick >= attacker.bindUntilTick) {
      for (let i = 0; i < CARDINAL_DIRS.length; i++) {
        const dx = CARDINAL_DIRS[i][0];
        const dz = CARDINAL_DIRS[i][1];
        if (world.canStep(attacker.plane, attacker.x, attacker.z, attacker.x + dx, attacker.z + dz)) {
          attacker.path = [{ x: attacker.x + dx, z: attacker.z + dz }];
          break;
        }
      }
    }
    return;
  }

  const adjacent =
    manhattanDist === 1 &&
    !isWallBlockedBetween(world, attacker.plane, attacker.x, attacker.z, defender.x, defender.z);

  if (!adjacent) {
    if (
      world.tick >= attacker.bindUntilTick &&
      shouldRequeueChasePath(attacker, 'player', defender.id, defender.x, defender.z, world.tick)
    ) {
      world.queuePathTo(attacker, defender.x, defender.z, {
        adjacent: true,
        cardinalOnly: true,
      });
    }
    return;
  }

  attacker.path = [];
  if (attacker.attackDelay > 0) return;

  const bonuses = getCachedEquipmentBonuses(attacker);
  const prayerMult = getCachedPrayerMultipliers(attacker.activePrayers);
  const meleeType = resolveMeleeAttackType(weapon, attacker.combatStyle);
  const styleAtkBonus =
    attacker.combatStyle === 'accurate' ? 3 : attacker.combatStyle === 'controlled' ? 1 : 0;
  const styleStrBonus =
    attacker.combatStyle === 'aggressive' ? 3 : attacker.combatStyle === 'controlled' ? 1 : 0;

  const effAtk =
    Math.floor(attacker.skills.attack.boostedLevel * prayerMult.atk) + styleAtkBonus + 8;
  const effStr =
    Math.floor(attacker.skills.strength.boostedLevel * prayerMult.str) + styleStrBonus + 8;
  const equipStyleAtk =
    meleeType === 'stab'
      ? bonuses.stabAtk
      : meleeType === 'slash'
        ? bonuses.slashAtk
        : bonuses.crushAtk;

  let hitsCount: 1 | 2 = 1;
  let accMult = 1.0;
  let dmgMult = 1.0;
  let disablesProtection = false;
  let defStyle: 'stab' | 'slash' | 'crush' = meleeType;

  // Apply Wilderness PK Skull if aggressor!
  applyWildernessSkullIfAggressor(world, attacker, defender);

  const authMeleeSpec = getAuthenticSpecialAttack(weapon);
  let usedMeleeSpec: typeof authMeleeSpec = undefined;
  if (attacker.specArmed && authMeleeSpec) {
    const spec = authMeleeSpec;
    if (attacker.specialEnergy >= spec.energyCost) {
      attacker.specialEnergy -= spec.energyCost;
      attacker.specArmed = false;
      usedMeleeSpec = spec;
      hitsCount = spec.hits;
      accMult = spec.accuracyMult;
      dmgMult = spec.damageMult;
      disablesProtection = Boolean(spec.disablesProtectionPvp);
      if (spec.id === 'puncture') defStyle = 'slash';
      world.addChat(attacker, `You unleash ${spec.name}!`);
    } else {
      attacker.specArmed = false;
    }
  }

  const bypassPvpMelee = shouldBonusAttackBypassProtection(attacker, weapon);
  const bonusPvpMaxMult = getBonusMaxHitMultiplier(attacker, weapon);
  const attackRoll = Math.floor(effAtk * (equipStyleAtk + 64) * accMult);
  const maxHit = Math.max(
    1,
    Math.floor(calcMeleeOrRangedMaxHit(effStr, bonuses.meleeStr) * dmgMult * bonusPvpMaxMult)
  );
  const defRoll = bypassPvpMelee ? 0 : calcPlayerDefenceRoll(defender, defStyle);
  const hitChance = bypassPvpMelee ? 1.0 : calcHitChance(attackRoll, defRoll);

  world.faceTile(attacker, defender.x, defender.z);
  world.playPlayerAnim(
    attacker,
    usedMeleeSpec ? 'spec_attack' : animForMeleeType(meleeType),
    usedMeleeSpec ? 3 : 2
  );
  const isPvpClaws = Boolean(usedMeleeSpec?.id === 'slice_and_dice');
  if (!isPvpClaws) {
    world.broadcastSfx(
      attacker.plane,
      attacker.x,
      attacker.z,
      usedMeleeSpec ? resolveSpecSfx(usedMeleeSpec.id) : 'sword_slash',
      14
    );
  }

  let totalPvpDealt = 0;
  if (isPvpClaws) {
    const res = executeDragonClawsSpec(world, attacker, 'player', defender, hitChance, maxHit, 1.0);
    totalPvpDealt = res.totalDamage;
    if (totalPvpDealt > 0) {
      grantMeleeXp(world, attacker, totalPvpDealt);
    }
    if (defender.currentHp <= 0 && !defender.dead) {
      startPlayerDeath(world, defender, attacker.id);
    }
  } else {
  for (let h = 0; h < hitsCount; h++) {
    if (defender.dead) break;
    const hit = Math.random() < hitChance;
    const rawDmg = hit ? Math.floor(Math.random() * (maxHit + 1)) : 0;
    const dealt = applyDamageToPlayer(
      world,
      defender,
      rawDmg,
      'melee',
      true,
      undefined,
      attacker.id,
      bypassPvpMelee
    );
    totalPvpDealt += dealt;
    if (dealt > 0) {
      grantMeleeXp(world, attacker, dealt);
      if (disablesProtection && usedMeleeSpec?.id !== 'sever') {
        disableOverheadPrayers(world, defender, 8);
      }
    }
  }
  }

  applyBonusSpecialAndSetPostHit(
    world,
    attacker,
    'player',
    defender,
    weapon,
    usedMeleeSpec,
    totalPvpDealt
  );
  applyWave6SpecialPostHit(
    world,
    attacker,
    'player',
    defender,
    weapon,
    usedMeleeSpec,
    totalPvpDealt
  );

  if (defender.dead) {
    attacker.combatTargetKind = null;
    attacker.combatTargetId = null;
  }
  attacker.attackDelay = getWeaponAttackSpeed(weapon);
  attacker.inCombatUntilTick = world.tick + 17;
  attacker.dirty = true;
}

// ============================================================================
// COMBAT TICK & MESSAGE DISPATCH
// ============================================================================

export function tickPlayerCombat(
  world: WorldHost,
  player: ServerPlayer,
  onNpcKilled: OnNpcKilledHandler
): void {
  // 1. Check death / respawn first
  if (player.dead) {
    if (world.tick >= player.deathTick) {
      finishPlayerRespawn(world, player);
    }
    return;
  }
  if (player.currentHp <= 0) {
    startPlayerDeath(world, player);
    return;
  }

  // 2. Cooldown timers (attackDelay, eatDelay, potionDelay, actionDelay) are decremented
  //    once per tick by GameWorld Phase 3 before invoking tickPlayerCombatAndSkilling.
  // Stunned players cannot swing or chase
  if (world.tick < player.stunUntilTick) return;

  // 3. Process Wilderness PvP combat target
  if (player.combatTargetKind === 'player' && player.combatTargetId !== null) {
    const defender = world.getPlayerById(player.combatTargetId);
    if (
      !defender ||
      defender.dead ||
      defender.plane !== player.plane ||
      Math.max(Math.abs(player.x - defender.x), Math.abs(player.z - defender.z)) > 32
    ) {
      player.combatTargetKind = null;
      player.combatTargetId = null;
      return;
    }
    tickPlayerVsPlayerCombat(world, player, defender);
    return;
  }

  // 4. Process active NPC combat target
  if (player.combatTargetKind !== 'npc' || player.combatTargetId === null) {
    return;
  }

  const npc = world.getNpcById(player.combatTargetId);
  if (!npc || npc.dead || npc.plane !== player.plane) {
    player.combatTargetKind = null;
    player.combatTargetId = null;
    player.manualCastSpell = null;
    return;
  }

  const closest = getClosestNpcTile(player.x, player.z, npc);
  const chebyshevDist = Math.max(
    Math.abs(player.x - closest.x),
    Math.abs(player.z - closest.z)
  );
  if (chebyshevDist > 32) {
    player.combatTargetKind = null;
    player.combatTargetId = null;
    player.manualCastSpell = null;
    return;
  }

  // Determine attack mode: Magic (manual/autocast) > Ranged > Melee
  const activeSpell = player.manualCastSpell ?? player.autocastSpell;
  if (activeSpell) {
    const inRange =
      chebyshevDist <= 10 &&
      world.hasLineOfSight(player.plane, player.x, player.z, closest.x, closest.z);

    if (inRange) {
      player.path = [];
      if (player.attackDelay === 0) {
        const castOk = castCombatSpellOnNpc(world, player, npc, activeSpell);
        // If manual cast failed/completed and no autocast, clear combat target for one-shot curse/bind/manual
        if (!castOk && !player.autocastSpell) {
          player.combatTargetKind = null;
          player.combatTargetId = null;
        } else if (castOk && !player.autocastSpell) {
          // One-shot manual spell cast completes without forcing melee walk-in!
          player.combatTargetKind = null;
          player.combatTargetId = null;
        }
      }
    } else if (
      world.tick >= player.bindUntilTick &&
      shouldRequeueChasePath(player, 'npc', npc.id, closest.x, closest.z, world.tick)
    ) {
      world.queuePathTo(player, closest.x, closest.z, {
        adjacent: true,
        targetWidth: npc.archetype.size,
        targetDepth: npc.archetype.size,
      });
    }
    return;
  }

  const weapon = getEquippedWeapon(player);
  if (isRangedWeapon(weapon) && weapon) {
    const baseRange = getRangedWeaponBaseRange(weapon);
    const attackRange =
      player.combatStyle === 'longrange'
        ? Math.min(10, baseRange + 2)
        : baseRange;

    const inRange =
      chebyshevDist <= attackRange &&
      world.hasLineOfSight(player.plane, player.x, player.z, closest.x, closest.z);

    if (inRange) {
      player.path = [];
      if (player.attackDelay === 0) {
        executeRangedShot(world, player, npc, weapon);
      }
    } else if (
      world.tick >= player.bindUntilTick &&
      shouldRequeueChasePath(player, 'npc', npc.id, closest.x, closest.z, world.tick)
    ) {
      world.queuePathTo(player, closest.x, closest.z, {
        adjacent: true,
        targetWidth: npc.archetype.size,
        targetDepth: npc.archetype.size,
      });
    }
    return;
  }

  // Melee combat
  if (isOverlappingNpc(player.x, player.z, npc)) {
    // Step 1 walkable cardinal tile out if standing under NPC (never onto NPC footprint)
    if (world.tick >= player.bindUntilTick) {
      let chosen: { x: number; z: number } | null = null;
      for (let i = 0; i < CARDINAL_DIRS.length; i++) {
        const nx = player.x + CARDINAL_DIRS[i][0];
        const nz = player.z + CARDINAL_DIRS[i][1];
        if (!world.canStep(player.plane, player.x, player.z, nx, nz)) continue;
        if (!isOverlappingNpc(nx, nz, npc)) {
          chosen = { x: nx, z: nz };
          break;
        }
        if (!chosen) chosen = { x: nx, z: nz };
      }
      if (chosen) {
        player.path = [chosen];
      }
    }
    return;
  }

  if (isMeleeAdjacentToNpc(world, player.plane, player.x, player.z, npc)) {
    player.path = [];
    if (player.attackDelay === 0) {
      executeMeleeSwing(world, player, npc, onNpcKilled);
    }
  } else if (
    world.tick >= player.bindUntilTick &&
    shouldRequeueChasePath(player, 'npc', npc.id, npc.x, npc.z, world.tick)
  ) {
    // Convert SW-anchored NPC footprint to NW corner (x, z - size + 1) for BFS target footprint
    const footprintNorthZ = npc.z - (npc.archetype.size - 1);
    world.queuePathTo(player, npc.x, footprintNorthZ, {
      adjacent: true,
      cardinalOnly: true,
      targetWidth: npc.archetype.size,
      targetDepth: npc.archetype.size,
    });
    // Guard against stepping onto the target NPC's tile if it just moved
    while (
      player.path.length > 0 &&
      isOverlappingNpc(
        player.path[player.path.length - 1].x,
        player.path[player.path.length - 1].z,
        npc
      )
    ) {
      player.path.pop();
    }
  }
}

export function handleCombatMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'set_combat_style') {
    if (player.dead) return true;
    if (typeof msg.style !== 'string' || !VALID_COMBAT_STYLES.has(msg.style)) {
      return true;
    }
    const weapon = getEquippedWeapon(player);
    const validStyle = msg.style as CombatStyle;
    if (
      (validStyle === 'rapid' || validStyle === 'longrange') &&
      !isRangedWeapon(weapon)
    ) {
      return true;
    }
    if (
      (validStyle === 'autocast' || validStyle === 'defensive_autocast') &&
      !player.autocastSpell
    ) {
      return true;
    }
    player.combatStyle = validStyle;
    world.sendEquipment(player);
    world.sendJson(player, {
      t: 'state_sync',
      state: { combatStyle: player.combatStyle },
    });
    player.dirty = true;
    return true;
  }

  if (msg.t === 'toggle_special') {
    if (player.dead) return true;
    const weapon = getEquippedWeapon(player);
    const authSpec = getAuthenticSpecialAttack(weapon);
    if (!authSpec) {
      player.specArmed = false;
      world.addChat(player, 'Your equipped weapon does not have a special attack.');
      return true;
    }
    if (tryHandleInstantSpecialToggle(world, player, weapon)) {
      return true;
    }
    if (!player.specArmed && player.specialEnergy < authSpec.energyCost) {
      world.addChat(player, 'You do not have enough special attack energy.');
      return true;
    }
    player.specArmed = !player.specArmed;
    world.sendJson(player, {
      t: 'state_sync',
      state: { specArmed: player.specArmed },
    });
    return true;
  }

  if (msg.t === 'items_kept_on_death_req') {
    const calc = computeItemsKeptOnDeath(world, player);
    world.sendJson(player, {
      t: 'kept_on_death_open',
      skulled: calc.skulled,
      protectItem: calc.protectItem,
      wildernessLevel: calc.wildernessLevel,
      kept: calc.kept,
      lost: calc.lost,
      riskValueGp: calc.riskValueGp,
      gravestoneFeeGp: calc.gravestoneFeeGp,
      isSafeArea: calc.isSafeArea,
      goesToGravestone: calc.goesToGravestone,
    });
    return true;
  }

  if (msg.t === 'toggle_auto_retaliate') {
    player.autoRetaliate = Boolean(msg.enabled);
    world.sendJson(player, {
      t: 'state_sync',
      state: { autoRetaliate: player.autoRetaliate },
    });
    player.dirty = true;
    return true;
  }

  if (msg.t === 'equip_remove') {
    unequipItem(world, player, msg.equipSlot);
    return true;
  }

  if (msg.t === 'interact_npc' && msg.action === 'Attack') {
    if (player.dead || world.tick < player.stunUntilTick) return true;
    if (!isValidPositiveInt32(msg.npcId)) return true;
    const npc = world.getNpcById(msg.npcId);
    if (!npc || npc.dead || npc.plane !== player.plane) return true;
    if (npc.archetype.combatLevel <= 0) {
      world.addChat(player, `You cannot attack ${npc.archetype.name}.`);
      return true;
    }
    if (distToNpcFootprint(player.x, player.z, npc) > MAX_COMBAT_PACKET_DIST) {
      world.addChat(player, 'That target is too far away.');
      return true;
    }
    const singleWay = canPlayerEngageNpcCombat(world, player, npc);
    if (!singleWay.allowed) {
      if (singleWay.reason) world.addChat(player, singleWay.reason);
      return true;
    }
    world.clearPlayerActions(player, true);
    player.combatTargetKind = 'npc';
    player.combatTargetId = npc.id;
    player.manualCastSpell = null;
    return true;
  }

  if (msg.t === 'interact_player' && (msg.action as string) === 'Attack') {
    startPlayerPvpAttack(world, player, msg.playerId);
    return true;
  }

  return false;
}
