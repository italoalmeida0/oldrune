// Authentic 2007 OSRS Wilderness & Combat Rules Engine:
// - 20-Minute (2,000-tick) PK Skulling (keepCount = 0 / +1 Protect Item when skulled!)
// - Multi-Combat vs Single-Way Combat Zones + PJ Timer
// - PvP Damage Attribution (top-damage killer loot ownership)
// - Tele Block (Lvl 85: 500t / 250t w/ Protect Magic + 100t post-expiry immunity)
// - PvP Bind/Snare Protection Halving + 5-tick Bind Immunity
// - 10-Minute (1,000-tick) Area NPC Aggression Tolerance

import {
  CAVERN_REGION_BOUNDS,
  WILDERNESS_DITCH_Z,
  getWildernessLevel,
  type Plane,
} from '../../shared/types.js';
import { getZoneAt } from '../../shared/worldMap.js';
import { VARROCK_ANCHORS } from '../../shared/regions/varrock.js';
import { BARBARIAN_EDGEVILLE_ANCHORS } from '../../shared/regions/barbarian_edgeville.js';
import { AL_KHARID_PORTALS } from '../../shared/regions/al_kharid.js';
import { KARAMJA_CRANDOR_CORSAIR_PORTALS } from '../../shared/regions/karamja_crandor_corsair.js';
import type { ServerNpc, ServerPlayer, WorldHost } from '../types.js';

export const SKULL_DURATION_TICKS = 2000; // 20 minutes (2000 * 600ms)
export const TELEBLOCK_FULL_TICKS = 500; // 5 minutes
export const TELEBLOCK_HALF_TICKS = 250; // 2m30s w/ Protect from Magic
export const TELEBLOCK_IMMUNITY_TICKS = 100; // 1 minute post-expiry immunity
export const SINGLE_WAY_PJ_TICKS = 8; // 4.8s single-way combat lock
export const AGGRO_TOLERANCE_TICKS = 1000; // 10 minutes in same 21x21 area
export const PVP_DAMAGE_EXPIRE_TICKS = 100; // 60s attribution window

// ============================================================================
// AUTHENTIC F2P MULTI-COMBAT ZONES
// ============================================================================

interface Rect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  plane?: Plane;
}

const MULTI_COMBAT_RECTS: readonly Rect2D[] = [
  // Lumbridge East Goblin Hut area (east of River Lum bridge)
  { minX: 472, maxX: 500, minZ: 790, maxZ: 850, plane: 0 },
  // Al Kharid Palace Courtyard & Guards
  {
    minX: AL_KHARID_PORTALS.spawn.x - 20,
    maxX: AL_KHARID_PORTALS.spawn.x + 20,
    minZ: AL_KHARID_PORTALS.spawn.z - 18,
    maxZ: AL_KHARID_PORTALS.spawn.z + 25,
    plane: 0,
  },
  // Varrock South Dark Wizards' Stone Circle
  {
    minX: VARROCK_ANCHORS.darkWizardsCircle.x - 18,
    maxX: VARROCK_ANCHORS.darkWizardsCircle.x + 18,
    minZ: VARROCK_ANCHORS.darkWizardsCircle.z - 18,
    maxZ: VARROCK_ANCHORS.darkWizardsCircle.z + 18,
    plane: 0,
  },
  // Barbarian Village Longhall
  {
    minX: BARBARIAN_EDGEVILLE_ANCHORS.barbarianVillage.x - 16,
    maxX: BARBARIAN_EDGEVILLE_ANCHORS.barbarianVillage.x + 18,
    minZ: BARBARIAN_EDGEVILLE_ANCHORS.barbarianVillage.z - 16,
    maxZ: BARBARIAN_EDGEVILLE_ANCHORS.barbarianVillage.z + 18,
    plane: 0,
  },
  // Ice Mountain / Black Knights' Fortress area
  {
    minX: BARBARIAN_EDGEVILLE_ANCHORS.blackKnightsFortress.x - 30,
    maxX: BARBARIAN_EDGEVILLE_ANCHORS.blackKnightsFortress.x + 30,
    minZ: BARBARIAN_EDGEVILLE_ANCHORS.blackKnightsFortress.z - 26,
    maxZ: BARBARIAN_EDGEVILLE_ANCHORS.blackKnightsFortress.z + 48,
    plane: 0,
  },
  // Crandor Island (Elvarg & Moss Giants)
  {
    minX: Math.max(8, KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorShipwreck.x - 36),
    maxX: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorShipwreck.x + 34,
    minZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorShipwreck.z - 55,
    maxZ: KARAMJA_CRANDOR_CORSAIR_PORTALS.crandorShipwreck.z + 30,
    plane: 0,
  },
  // Wilderness East Multi-Combat (Chaos Temple, Boneyard, Greater Demons, Lava Maze, Rogues' Castle)
  // Leaves Edgeville West Wilderness (x < 390, z >= 195) authentic Single-Way!
  { minX: 390, maxX: CAVERN_REGION_BOUNDS.minX - 1, minZ: 10, maxZ: WILDERNESS_DITCH_Z - 1, plane: 0 },
  // Deep Wilderness North Multi-Combat (Level 35+ Wilderness)
  { minX: 180, maxX: CAVERN_REGION_BOUNDS.minX - 1, minZ: 10, maxZ: 194, plane: 0 },
  // Stronghold of Security Floors 1-4 (CAVERN_REGION_BOUNDS)
  { minX: 820, maxX: 1018, minZ: 72, maxZ: 242, plane: 0 },
];

export function isMultiCombatTile(
  world: WorldHost,
  plane: Plane,
  x: number,
  z: number
): boolean {
  // Respect shared ZoneDef.multiCombat flag if authored on worldMap
  const zone = getZoneAt(x, z) as { multiCombat?: boolean } | undefined;
  if (zone && typeof zone.multiCombat === 'boolean') {
    return zone.multiCombat;
  }
  for (let i = 0; i < MULTI_COMBAT_RECTS.length; i++) {
    const r = MULTI_COMBAT_RECTS[i];
    if (r.plane !== undefined && r.plane !== plane) continue;
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// SINGLE-WAY COMBAT & PJ TIMER TRACKING
// ============================================================================

interface LastAttackEntry {
  attackerKind: 'player' | 'npc';
  attackerId: number;
  untilTick: number;
}

const playerUnderAttack = new Map<number, LastAttackEntry>();
const npcUnderAttack = new Map<number, { playerId: number; untilTick: number }>();

export function recordPlayerAttackedBy(
  world: WorldHost,
  victimPlayerId: number,
  attackerKind: 'player' | 'npc',
  attackerId: number
): void {
  playerUnderAttack.set(victimPlayerId, {
    attackerKind,
    attackerId,
    untilTick: world.tick + SINGLE_WAY_PJ_TICKS,
  });
  const victim = world.getPlayerById(victimPlayerId);
  if (victim) {
    victim.lastAttackedAtTick = world.tick;
    if (attackerKind === 'player') {
      victim.lastAttackerPlayerId = attackerId;
    }
  }
}

export function recordNpcAttackedBy(
  world: WorldHost,
  npcId: number,
  playerId: number
): void {
  npcUnderAttack.set(npcId, {
    playerId,
    untilTick: world.tick + SINGLE_WAY_PJ_TICKS,
  });
}

export function clearNpcCombatLock(npcId: number): void {
  npcUnderAttack.delete(npcId);
}

/**
 * Checks whether `attacker` is allowed to engage a target player in single-way vs multi-combat.
 */
export function canPlayerEngagePlayerCombat(
  world: WorldHost,
  attacker: ServerPlayer,
  defender: ServerPlayer
): { allowed: boolean; reason?: string } {
  const multi =
    isMultiCombatTile(world, defender.plane, defender.x, defender.z) &&
    isMultiCombatTile(world, attacker.plane, attacker.x, attacker.z);
  if (multi) return { allowed: true };

  // Check if defender is already in active single-way combat with someone else
  const defLock = playerUnderAttack.get(defender.id);
  if (defLock && defLock.untilTick > world.tick) {
    if (defLock.attackerKind !== 'player' || defLock.attackerId !== attacker.id) {
      return {
        allowed: false,
        reason: 'That player is already in combat.',
      };
    }
  }

  // Check if attacker is already under attack by someone else
  const atkLock = playerUnderAttack.get(attacker.id);
  if (atkLock && atkLock.untilTick > world.tick) {
    if (atkLock.attackerKind !== 'player' || atkLock.attackerId !== defender.id) {
      return {
        allowed: false,
        reason: "I'm already under attack!",
      };
    }
  }

  return { allowed: true };
}

/**
 * Checks whether `attacker` can engage `npc` under single-way vs multi-combat rules.
 */
export function canPlayerEngageNpcCombat(
  world: WorldHost,
  attacker: ServerPlayer,
  npc: ServerNpc
): { allowed: boolean; reason?: string } {
  const multi =
    isMultiCombatTile(world, npc.plane, npc.x, npc.z) &&
    isMultiCombatTile(world, attacker.plane, attacker.x, attacker.z);
  if (multi) return { allowed: true };

  // If NPC is actively fighting another living player in single-way
  const npcLock = npcUnderAttack.get(npc.id);
  if (
    npcLock &&
    npcLock.untilTick > world.tick &&
    npcLock.playerId !== attacker.id
  ) {
    const other = world.getPlayerById(npcLock.playerId);
    if (other && !other.dead && other.plane === npc.plane) {
      return { allowed: false, reason: 'Someone else is fighting that.' };
    }
  }

  // If player is already under attack by a different NPC or player in single-way
  const atkLock = playerUnderAttack.get(attacker.id);
  if (atkLock && atkLock.untilTick > world.tick) {
    if (atkLock.attackerKind !== 'npc' || atkLock.attackerId !== npc.id) {
      return { allowed: false, reason: "I'm already under attack!" };
    }
  }

  return { allowed: true };
}

/**
 * Checks whether an aggressive NPC may engage `target` under single-way rules.
 */
export function canNpcAggroPlayerInCombatZone(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): boolean {
  if (isMultiCombatTile(world, target.plane, target.x, target.z)) {
    return true;
  }
  const lock = playerUnderAttack.get(target.id);
  if (lock && lock.untilTick > world.tick) {
    if (lock.attackerKind !== 'npc' || lock.attackerId !== npc.id) {
      return false;
    }
  }
  return true;
}

// ============================================================================
// WILDERNESS 20-MINUTE PK SKULLING
// ============================================================================

const skullUntilFallback = new Map<number, number>();
// attackerId -> Map<victimId, attackedAtUntilTick> (20-min self-defense memory)
const pvpAggroMemory = new Map<number, Map<number, number>>();

type SkullAwarePlayer = ServerPlayer & { skullUntilTick?: number };

export function getPlayerSkullUntilTick(player: ServerPlayer): number {
  const field = (player as SkullAwarePlayer).skullUntilTick;
  if (typeof field === 'number' && field > 0) return field;
  return skullUntilFallback.get(player.id) ?? 0;
}

export function setPlayerSkullUntilTick(player: ServerPlayer, untilTick: number): void {
  (player as SkullAwarePlayer).skullUntilTick = untilTick;
  if (untilTick > 0) {
    skullUntilFallback.set(player.id, untilTick);
  } else {
    skullUntilFallback.delete(player.id);
  }
  player.metaVersion++;
  player.dirty = true;
}

export function isPlayerSkulled(world: WorldHost, player: ServerPlayer): boolean {
  return getPlayerSkullUntilTick(player) > world.tick;
}

export function clearPlayerSkull(player: ServerPlayer): void {
  const prev = getPlayerSkullUntilTick(player);
  if (prev > 0) {
    setPlayerSkullUntilTick(player, 0);
  } else {
    skullUntilFallback.delete(player.id);
  }
  pvpAggroMemory.delete(player.id);
}

/**
 * Applies a 20-minute (2,000-tick) PK Skull if `attacker` attacks `defender`
 * and `defender` has NOT attacked `attacker` within the past 20 minutes.
 */
export function applyWildernessSkullIfAggressor(
  world: WorldHost,
  attacker: ServerPlayer,
  defender: ServerPlayer
): void {
  if (getWildernessLevel(attacker.x, attacker.z, attacker.plane) <= 0) return;

  // Record that attacker attacked defender
  let atkMap = pvpAggroMemory.get(attacker.id);
  if (!atkMap) {
    atkMap = new Map<number, number>();
    pvpAggroMemory.set(attacker.id, atkMap);
  }
  atkMap.set(defender.id, world.tick + SKULL_DURATION_TICKS);

  // If defender already attacked attacker recently, attacker is retaliating -> NO skull!
  const defAttackedMeUntil = pvpAggroMemory.get(defender.id)?.get(attacker.id) ?? 0;
  if (defAttackedMeUntil > world.tick) {
    return;
  }

  const wasSkulled = isPlayerSkulled(world, attacker);
  setPlayerSkullUntilTick(attacker, world.tick + SKULL_DURATION_TICKS);
  if (!wasSkulled) {
    world.addChat(
      attacker,
      'You have been skulled for attacking an unskulled player! You will lose all items on death (unless using Protect Item).',
      'alert'
    );
  }
}

// ============================================================================
// PVP DAMAGE ATTRIBUTION (KILLER LOOT OWNERSHIP)
// ============================================================================

// victimId -> Map<attackerPlayerId, { dmg, lastTick }>
const pvpDamageMap = new Map<number, Map<number, { dmg: number; lastTick: number }>>();

export function recordPlayerPvpDamage(
  world: WorldHost,
  victimPlayerId: number,
  attackerPlayerId: number,
  damage: number
): void {
  if (damage <= 0 || victimPlayerId === attackerPlayerId) return;
  let m = pvpDamageMap.get(victimPlayerId);
  if (!m) {
    m = new Map();
    pvpDamageMap.set(victimPlayerId, m);
  }
  const prev = m.get(attackerPlayerId);
  if (prev && world.tick - prev.lastTick <= PVP_DAMAGE_EXPIRE_TICKS) {
    prev.dmg += damage;
    prev.lastTick = world.tick;
  } else {
    m.set(attackerPlayerId, { dmg: damage, lastTick: world.tick });
  }
}

export function resolvePvpKillerId(
  world: WorldHost,
  victimPlayerId: number
): number | null {
  const m = pvpDamageMap.get(victimPlayerId);
  if (!m || m.size === 0) return null;
  let bestId: number | null = null;
  let bestDmg = 0;
  for (const [attackerId, rec] of m.entries()) {
    if (world.tick - rec.lastTick > PVP_DAMAGE_EXPIRE_TICKS) continue;
    if (rec.dmg > bestDmg) {
      const p = world.getPlayerById(attackerId);
      if (p && !p.dead) {
        bestDmg = rec.dmg;
        bestId = attackerId;
      }
    }
  }
  return bestId;
}

export function clearPlayerPvpDamage(victimPlayerId: number): void {
  pvpDamageMap.delete(victimPlayerId);
}

// ============================================================================
// TELE BLOCK & PVP BIND IMMUNITY
// ============================================================================

const teleblockUntil = new Map<number, number>();
const teleblockImmuneUntil = new Map<number, number>();
const playerBindImmuneUntil = new Map<number, number>();

export function isPlayerTeleblocked(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const until = Math.max(
    player.teleblockedUntilTick ?? 0,
    teleblockUntil.get(player.id) ?? 0
  );
  if (until <= world.tick) return false;
  // Leaving Wilderness clears Tele Block authentically
  if (getWildernessLevel(player.x, player.z, player.plane) <= 0) {
    teleblockUntil.delete(player.id);
    player.teleblockedUntilTick = 0;
    return false;
  }
  return true;
}

export function getTeleblockRemainingTicks(
  world: WorldHost,
  player: ServerPlayer
): number {
  if (!isPlayerTeleblocked(world, player)) return 0;
  const until = Math.max(
    player.teleblockedUntilTick ?? 0,
    teleblockUntil.get(player.id) ?? 0
  );
  return Math.max(0, until - world.tick);
}

export function canCastTeleblockOn(
  world: WorldHost,
  defender: ServerPlayer
): { ok: boolean; reason?: string } {
  if (isPlayerTeleblocked(world, defender)) {
    return { ok: false, reason: 'That player is already affected by a teleblock spell.' };
  }
  if ((teleblockImmuneUntil.get(defender.id) ?? 0) > world.tick) {
    return { ok: false, reason: 'That player is temporarily immune to Tele Block.' };
  }
  return { ok: true };
}

export function applyTeleBlock(
  world: WorldHost,
  defender: ServerPlayer,
  protectFromMagicActive: boolean
): number {
  const duration = protectFromMagicActive ? TELEBLOCK_HALF_TICKS : TELEBLOCK_FULL_TICKS;
  const endTick = world.tick + duration;
  teleblockUntil.set(defender.id, endTick);
  defender.teleblockedUntilTick = endTick;
  teleblockImmuneUntil.set(defender.id, endTick + TELEBLOCK_IMMUNITY_TICKS);
  world.addChat(
    defender,
    protectFromMagicActive
      ? 'A teleblock spell has been cast on you! Your Protect from Magic prayer halves its duration (2m 30s).'
      : 'A teleblock spell has been cast on you! You cannot teleport for 5 minutes.',
    'alert'
  );
  return duration;
}

export function clearPlayerTeleBlock(playerId: number, player?: ServerPlayer): void {
  teleblockUntil.delete(playerId);
  teleblockImmuneUntil.delete(playerId);
  if (player) {
    player.teleblockedUntilTick = 0;
  }
  playerBindImmuneUntil.delete(playerId);
}

export function canBindPlayer(world: WorldHost, defender: ServerPlayer): boolean {
  if (world.tick < defender.bindUntilTick) return false;
  if (world.tick < (playerBindImmuneUntil.get(defender.id) ?? 0)) return false;
  return true;
}

export function applyPvpBind(
  world: WorldHost,
  defender: ServerPlayer,
  baseBindTicks: number,
  protectFromMagicActive: boolean
): number {
  const duration = protectFromMagicActive
    ? Math.max(2, Math.floor(baseBindTicks / 2))
    : baseBindTicks;
  const endTick = world.tick + duration;
  defender.bindUntilTick = endTick;
  defender.path = [];
  playerBindImmuneUntil.set(defender.id, endTick + 5);
  world.addChat(defender, 'You have been frozen!', 'alert');
  return duration;
}

// ============================================================================
// 10-MINUTE AREA NPC AGGRESSION TOLERANCE TIMER
// ============================================================================

interface AggroToleranceAnchor {
  plane: Plane;
  x: number;
  z: number;
  sinceTick: number;
}

const playerAggroTolerance = new Map<number, AggroToleranceAnchor>();

/**
 * Updates `player`'s 21x21 area aggression anchor and returns true if player is
 * still within the 10-minute (1,000-tick) aggression window.
 */
export function isPlayerAggroEligibleByTolerance(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const prev = playerAggroTolerance.get(player.id);
  if (
    !prev ||
    prev.plane !== player.plane ||
    Math.abs(player.x - prev.x) > 10 ||
    Math.abs(player.z - prev.z) > 10
  ) {
    playerAggroTolerance.set(player.id, {
      plane: player.plane,
      x: player.x,
      z: player.z,
      sinceTick: world.tick,
    });
    return true;
  }
  return world.tick - prev.sinceTick < AGGRO_TOLERANCE_TICKS;
}

export function clearPlayerWildernessState(playerId: number): void {
  playerUnderAttack.delete(playerId);
  skullUntilFallback.delete(playerId);
  pvpAggroMemory.delete(playerId);
  for (const m of pvpAggroMemory.values()) {
    m.delete(playerId);
  }
  pvpDamageMap.delete(playerId);
  for (const m of pvpDamageMap.values()) {
    m.delete(playerId);
  }
  teleblockUntil.delete(playerId);
  teleblockImmuneUntil.delete(playerId);
  playerBindImmuneUntil.delete(playerId);
  playerAggroTolerance.delete(playerId);
}
