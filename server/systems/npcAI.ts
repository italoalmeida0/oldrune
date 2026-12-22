// Authentic 2007 OSRS NPC AI Engine (All 250 World Spawns across 10 F2P Regions):
// Exact OSRS Naive Greedy Pursuit (true safespotting!), 12-tile Leash, Aggro Radius & 2x Combat Rule,
// Wandering, Melee & Magic NPC Attacks, Weighted Drop Tables, Respawns, Wool Regrowth,
// Ship Charters (Port Sarim <-> Karamja), and Multi-Option NPC Dialogue Trees.

import {
  CollisionFlag,
  CORSAIR_DOCK,
  CRANDOR_DOCK,
  HitsplatKind,
  KARAMJA_DOCK,
  PORT_SARIM_DOCK,
  ProjectileKind,
  WORLD_SIZE,
  type PlayerAppearance,
} from '../../shared/types.js';
import { getTileHeight, getTileIndex, getWaterSurfaceY } from '../../shared/worldMap.js';
import { DUNGEON_PORTALS } from '../../shared/regions/dungeons.js';
import { ITEMS_BY_ID } from '../../shared/items.js';
import { MAX_QUEST_POINTS, QUESTS_BY_ID, type QuestId } from '../../shared/quests.js';
import { calcHitChance, type SkillId } from '../../shared/skills.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type {
  ActiveDialogueStep,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { applyProtectionPrayerDamage } from './prayer.js';
import {
  clearNpcMagicState,
  getClosestNpcTile,
  getNpcLastHitStyle,
} from './magic.js';
import {
  clearNpcBonusState,
  hasDragonfireShieldProtection,
  tryExecuteBonusBossAttack,
} from './bonus_expansion.js';
import { tryExecuteWave6BossAttack } from './wave6_endgame.js';
import { playPlayerBlockAnim } from './animHelpers.js';
import {
  applyDamageToPlayer,
  calcPlayerDefenceRoll,
  hasAntifireProtection,
  isMeleeAdjacentToNpc,
  isOverlappingNpc,
  startPlayerDeath,
} from './combat.js';
import { buildTutorialNpcDialogue } from './tutorial.js';
import { buildQuestNpcDialogue, onQuestNpcKilled } from './quests.js';
import { rollBonusClueAndTalismanDrops } from './clues.js';
import { openTanningInterface } from './skilling.js';
import { openBank } from './banking.js';
import { openGrandExchange } from './grandExchange.js';
import { buildDeathNpcDialogue } from './death.js';
import { openShop, resolveShopIdForNpc } from './shops.js';
import { getTollGateWall } from './perfCache.js';
import { isNearNpc } from './security.js';
import {
  canNpcAggroPlayerInCombatZone,
  clearNpcCombatLock,
  isPlayerAggroEligibleByTolerance,
  recordNpcAttackedBy,
  recordPlayerAttackedBy,
} from './wilderness.js';

const NPC_LEASH_RANGE = 12;
const MAX_AGGRO_SCAN = 24;
const MAX_OCCUPANCY_SCAN = 32;
const CARDINAL_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
];

function randInt(min: number, max: number): number {
  if (max <= min) return min;
  return min + Math.floor(Math.random() * (max - min + 1));
}

function wouldNpcOverlapTile(
  nx: number,
  nz: number,
  size: number,
  tx: number,
  tz: number
): boolean {
  return tx >= nx && tx <= nx + size - 1 && tz >= nz - size + 1 && tz <= nz;
}

function isFootprintOccupiedByPlayer(
  world: WorldHost,
  plane: number,
  nx: number,
  nz: number,
  size: number
): boolean {
  // O(1) tile occupancy fast-path exposed by server-core spatial grid (zero hotspot cell scan!)
  const fastWorld = world as WorldHost & {
    hasLivingPlayerAt?: (plane: 0 | 1 | 2, x: number, z: number) => boolean;
    getNearbyPlayers: (
      plane: 0 | 1 | 2,
      x: number,
      z: number,
      radius: number,
      maxCount?: number
    ) => ServerPlayer[];
  };
  if (typeof fastWorld.hasLivingPlayerAt === 'function') {
    const p = plane as 0 | 1 | 2;
    for (let dx = 0; dx < size; dx++) {
      for (let dz = 0; dz < size; dz++) {
        if (fastWorld.hasLivingPlayerAt(p, nx + dx, nz - dz)) {
          return true;
        }
      }
    }
    return false;
  }

  // Bounded fallback if hasLivingPlayerAt is unavailable
  const nearby = fastWorld.getNearbyPlayers(
    plane as 0 | 1 | 2,
    nx,
    nz,
    size + 1,
    MAX_OCCUPANCY_SCAN
  );
  const limit = Math.min(nearby.length, MAX_OCCUPANCY_SCAN);
  for (let i = 0; i < limit; i++) {
    const p = nearby[i];
    if (p.dead) continue;
    if (wouldNpcOverlapTile(nx, nz, size, p.x, p.z)) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// NAIVE GREEDY PURSUIT AI (AUTHENTIC OSRS SAFESPOTTING BEHAVIOR)
// ============================================================================

function isPureWaterTile(
  world: WorldHost,
  plane: 0 | 1 | 2,
  x: number,
  z: number
): boolean {
  if (plane !== 0) return false;
  if (x < 1 || z < 1 || x >= WORLD_SIZE - 1 || z >= WORLD_SIZE - 1) return false;
  const idx = getTileIndex(0, x, z);
  const bridges = world.map.bridgeTiles;
  if (bridges) {
    // Reject bridge tiles AND cardinally bridge-adjacent tiles (prevents ducks swimming onto bridge ramps or under decks!)
    if (
      bridges[idx] !== 0 ||
      bridges[getTileIndex(0, x + 1, z)] !== 0 ||
      bridges[getTileIndex(0, x - 1, z)] !== 0 ||
      bridges[getTileIndex(0, x, z + 1)] !== 0 ||
      bridges[getTileIndex(0, x, z - 1)] !== 0
    ) {
      return false;
    }
  }
  const flags = world.map.collision[idx];
  if ((flags & CollisionFlag.WATER) === 0 || (flags & ~CollisionFlag.WATER) !== 0) {
    return false;
  }
  // Require genuine open water depth (>= 0.18m below water surface) so ducks never clip dry embankments or shallow mud edges!
  const waterY = getWaterSurfaceY(world.map, x + 0.5, z + 0.5);
  const bedY = getTileHeight(world.map, 0, x + 0.5, z + 0.5);
  return waterY - bedY >= 0.18;
}

function isDuckNpc(npc: ServerNpc): boolean {
  return npc.archetype.typeId === 'duck' || npc.archetype.modelId === 'duck';
}

function canDuckSwimStep(
  world: WorldHost,
  npc: ServerNpc,
  sx: number,
  sz: number
): boolean {
  if (!isDuckNpc(npc) || npc.plane !== 0) return false;
  const nx = npc.x + sx;
  const nz = npc.z + sz;
  if (!isPureWaterTile(world, npc.plane, nx, nz)) return false;
  if (sx !== 0 && sz !== 0) {
    if (
      !isPureWaterTile(world, npc.plane, npc.x + sx, npc.z) ||
      !isPureWaterTile(world, npc.plane, npc.x, npc.z + sz)
    ) {
      return false;
    }
  }
  return true;
}

function playNpcWalkAnim(world: WorldHost, npc: ServerNpc): void {
  if (
    world.tick < npc.animUntilTick &&
    npc.animId !== 'idle' &&
    npc.animId !== 'walk' &&
    npc.animId !== 'run'
  ) {
    return;
  }
  world.playNpcAnim(npc, 'walk', 1);
}

function stepNpcNaiveGreedy(
  world: WorldHost,
  npc: ServerNpc,
  targetX: number,
  targetZ: number,
  avoidTargetOverlap = true
): boolean {
  const size = npc.archetype.size;
  const aquaticDuck = isDuckNpc(npc);
  const stepAllowed = (sx: number, sz: number): boolean =>
    aquaticDuck
      ? canDuckSwimStep(world, npc, sx, sz)
      : world.canNpcStep(npc.plane, npc.x, npc.z, sx, sz, size);

  // If currently overlapping the target tile (1x1 or 2x2), step 1 cardinal tile OFF (W/E/S/N)
  if (avoidTargetOverlap && wouldNpcOverlapTile(npc.x, npc.z, size, targetX, targetZ)) {
    for (let i = 0; i < CARDINAL_DIRS.length; i++) {
      const cx = CARDINAL_DIRS[i][0];
      const cz = CARDINAL_DIRS[i][1];
      const nx = npc.x + cx;
      const nz = npc.z + cz;
      if (
        stepAllowed(cx, cz) &&
        !wouldNpcOverlapTile(nx, nz, size, targetX, targetZ)
      ) {
        world.faceTile(npc, targetX, targetZ);
        world.moveNpc(npc, nx, nz);
        playNpcWalkAnim(world, npc);
        return true;
      }
    }
    return false;
  }

  const closest = getClosestNpcTile(targetX, targetZ, npc);
  const dx = Math.sign(targetX - closest.x);
  const dz = Math.sign(targetZ - closest.z);

  if (dx === 0 && dz === 0) return false;

  const canMoveTo = (sx: number, sz: number): boolean => {
    const nx = npc.x + sx;
    const nz = npc.z + sz;
    if (avoidTargetOverlap && wouldNpcOverlapTile(nx, nz, size, targetX, targetZ)) {
      return false;
    }
    return stepAllowed(sx, sz);
  };

  // 1. Try diagonal first (skipped automatically if it would step onto target's tile!)
  if (dx !== 0 && dz !== 0 && canMoveTo(dx, dz)) {
    world.faceTile(npc, npc.x + dx, npc.z + dz);
    world.moveNpc(npc, npc.x + dx, npc.z + dz);
    playNpcWalkAnim(world, npc);
    return true;
  }

  // 2. Try X axis (East/West priority)
  if (dx !== 0 && canMoveTo(dx, 0)) {
    world.faceTile(npc, npc.x + dx, npc.z);
    world.moveNpc(npc, npc.x + dx, npc.z);
    playNpcWalkAnim(world, npc);
    return true;
  }

  // 3. Try Z axis (North/South)
  if (dz !== 0 && canMoveTo(0, dz)) {
    world.faceTile(npc, npc.x, npc.z + dz);
    world.moveNpc(npc, npc.x, npc.z + dz);
    playNpcWalkAnim(world, npc);
    return true;
  }

  // 4. Otherwise stall in place (authentic OSRS safespot!)
  return false;
}

// ============================================================================
// NPC COMBAT EXECUTION (MELEE & MAGIC)
// ============================================================================

function executeNpcDragonfireAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): void {
  const hasShield = hasDragonfireShieldProtection(target);
  const hasAntifire = hasAntifireProtection(world, target);
  const isElvarg = npc.archetype.typeId === 'elvarg_dragon';
  // Authentic OSRS Elvarg dragonfire: up to 50 unshielded, 10 with Anti-dragon shield (1 w/ shield+antifire)!
  const baseMax = isElvarg ? 50 : 45;

  let maxFire: number;
  if (hasShield && hasAntifire) {
    maxFire = 1;
    world.addChat(
      target,
      'Your Anti-dragon shield and antifire potion completely protect you from the dragon fire!'
    );
  } else if (hasShield) {
    maxFire = isElvarg ? 10 : 5;
    world.addChat(
      target,
      'Your Anti-dragon shield absorbs most of the dragon fire!'
    );
  } else if (hasAntifire) {
    maxFire = isElvarg ? 20 : 15;
    world.addChat(
      target,
      'Your antifire potion shields you from some of the dragon fire!'
    );
  } else {
    maxFire = baseMax;
    world.addChat(
      target,
      'You are horribly burnt by the dragon fire! (Equip an Anti-dragon shield!)',
      'alert'
    );
  }

  let fireDmg = Math.floor(Math.random() * (maxFire + 1));
  const closest = getClosestNpcTile(target.x, target.z, npc);

  world.faceTile(npc, target.x, target.z);
  world.playNpcAnim(npc, 'attack_magic', 2);
  world.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_cast', 16);
  world.queueProjectile({
    srcX: closest.x,
    srcZ: closest.z,
    dstX: target.x,
    dstZ: target.z,
    plane: npc.plane,
    kind: ProjectileKind.DRAGONFIRE,
    ticks: 1,
  });

  // Dragonfire pierces normal Melee/Magic prayers (Anti-dragon shield is primary; Admin God Mode blocks all damage!)
  if (target.godMode) fireDmg = 0;
  target.currentHp = Math.max(0, target.currentHp - fireDmg);
  target.skills.hitpoints.boostedLevel = target.currentHp;
  target.inCombatUntilTick = world.tick + 17;
  target.lastAttackerNpcId = npc.id;
  recordPlayerAttackedBy(world, target.id, 'npc', npc.id);
  world.queueHitsplat(
    {
      targetKind: 0,
      targetId: target.id,
      damage: fireDmg,
      hitType: fireDmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
    },
    target.plane,
    target.x,
    target.z
  );
  playPlayerBlockAnim(world, target, 2);
  world.broadcastSfx(
    target.plane,
    target.x,
    target.z,
    fireDmg > 0 ? 'magic_hit' : 'block',
    14
  );
  if (
    target.autoRetaliate &&
    !target.combatTargetId &&
    target.path.length === 0 &&
    target.currentHp > 0 &&
    !npc.dead
  ) {
    target.combatTargetKind = 'npc';
    target.combatTargetId = npc.id;
  }
  world.sendSkills(target);
  target.dirty = true;
  if (target.currentHp <= 0) {
    startPlayerDeath(world, target);
  }

  npc.attackDelay = npc.archetype.attackSpeed;
  npc.inCombatUntilTick = world.tick + 17;
}

/** Authentic Obor Hill Giant Boss Ranged boulder slam (max 26, blocked by Protect from Missiles!) */
function executeOborRangedAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): void {
  const npcAtkRoll = (npc.archetype.attack + 12) * 64;
  const playerDefRoll = calcPlayerDefenceRoll(target, 'ranged');
  const hitChance = calcHitChance(npcAtkRoll, playerDefRoll);
  const rawDmg =
    Math.random() < hitChance ? Math.floor(Math.random() * 27) : 0;
  const closest = getClosestNpcTile(target.x, target.z, npc);

  world.faceTile(npc, target.x, target.z);
  world.playNpcAnim(npc, 'attack_crush', 2);
  world.queueOverhead(
    {
      entityKind: 1,
      entityId: npc.id,
      text: 'SMASH!',
      color: 0,
      effect: 0,
    },
    npc.plane,
    npc.x,
    npc.z
  );
  world.queueProjectile({
    srcX: closest.x,
    srcZ: closest.z,
    dstX: target.x,
    dstZ: target.z,
    plane: npc.plane,
    kind: ProjectileKind.EARTH_BLAST,
    ticks: 1,
  });
  applyDamageToPlayer(world, target, rawDmg, 'ranged', false, npc.id);
  npc.attackDelay = npc.archetype.attackSpeed;
  npc.inCombatUntilTick = world.tick + 17;
}

/** Authentic Bryophyta Moss Giant Boss Magic strike (max 16, blocked by Protect from Magic!) */
function executeBryophytaMagicAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): void {
  const npcMagRoll = (Math.max(60, npc.archetype.magic) + 9) * 64;
  const playerMagDefRoll = calcPlayerDefenceRoll(target, 'magic');
  const hitChance = calcHitChance(npcMagRoll, playerMagDefRoll);
  const rawDmg =
    Math.random() < hitChance ? Math.floor(Math.random() * 17) : 0;
  const closest = getClosestNpcTile(target.x, target.z, npc);

  world.faceTile(npc, target.x, target.z);
  world.playNpcAnim(npc, 'attack_magic', 2);
  world.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_cast', 16);
  world.queueProjectile({
    srcX: closest.x,
    srcZ: closest.z,
    dstX: target.x,
    dstZ: target.z,
    plane: npc.plane,
    kind: ProjectileKind.EARTH_BOLT,
    ticks: 1,
  });
  applyDamageToPlayer(world, target, rawDmg, 'magic', false, npc.id);
  npc.attackDelay = npc.archetype.attackSpeed;
  npc.inCombatUntilTick = world.tick + 17;
}

function executeNpcMeleeAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): void {
  // Wave 6 Legendary Boss Attacks: TzTok-Jad telegraphed prayer-switch & General Graardor AoE slam!
  if (tryExecuteWave6BossAttack(world, npc, target)) {
    npc.attackDelay = npc.archetype.attackSpeed;
    npc.inCombatUntilTick = world.tick + 17;
    return;
  }
  // Wave 4 Iconic Boss Attacks: KBD 4-head Dragonfire multi-breath, Blue Dragon fire, Dharok & Verac!
  if (tryExecuteBonusBossAttack(world, npc, target, hasAntifireProtection(world, target))) {
    npc.attackDelay = npc.archetype.attackSpeed;
    npc.inCombatUntilTick = world.tick + 17;
    return;
  }
  // Authentic Dragonfire breath on Elvarg & Red Dragons (~40% of attacks!)
  if (
    (npc.archetype.typeId === 'elvarg_dragon' ||
      npc.archetype.typeId === 'red_dragon') &&
    Math.random() < 0.4
  ) {
    executeNpcDragonfireAttack(world, npc, target);
    return;
  }
  if (npc.archetype.typeId === 'obor' && Math.random() < 0.3) {
    executeOborRangedAttack(world, npc, target);
    return;
  }
  if (npc.archetype.typeId === 'bryophyta' && Math.random() < 0.35) {
    executeBryophytaMagicAttack(world, npc, target);
    return;
  }

  const garlicPenalty =
    npc.archetype.typeId === 'count_draynor' &&
    world.countItem(target, 'garlic') > 0
      ? 4
      : 0;

  const effAtk = Math.max(1, npc.currentAttack - garlicPenalty);
  const npcAtkRoll = (effAtk + 9) * 64;
  const playerDefRoll = calcPlayerDefenceRoll(target, 'crush');
  const hitChance = calcHitChance(npcAtkRoll, playerDefRoll);

  const effMaxHit = Math.max(
    1,
    npc.archetype.maxHit - (garlicPenalty > 0 ? 1 : 0)
  );
  const rawDamage =
    Math.random() < hitChance ? Math.floor(Math.random() * (effMaxHit + 1)) : 0;

  world.faceTile(npc, target.x, target.z);
  world.playNpcAnim(npc, 'attack_slash', 2);
  applyDamageToPlayer(world, target, rawDamage, 'melee', false, npc.id);

  npc.attackDelay = npc.archetype.attackSpeed;
  npc.inCombatUntilTick = world.tick + 17;
}

function executeNpcMagicAttack(
  world: WorldHost,
  npc: ServerNpc,
  target: ServerPlayer
): void {
  const isRangedNpc = npc.archetype.attackStyle === 'ranged';
  const style: 'ranged' | 'magic' = isRangedNpc ? 'ranged' : 'magic';
  const npcAtkStat = isRangedNpc ? npc.archetype.ranged : npc.archetype.magic;
  const npcAtkRoll = (npcAtkStat + 9) * 64;
  const playerDefRoll = calcPlayerDefenceRoll(target, style);
  const hitChance = calcHitChance(npcAtkRoll, playerDefRoll);
  const rawDamage =
    Math.random() < hitChance
      ? Math.floor(Math.random() * (npc.archetype.maxHit + 1))
      : 0;

  const finalDamage = applyProtectionPrayerDamage(
    rawDamage,
    style,
    target.activePrayers,
    false
  );

  const closest = getClosestNpcTile(target.x, target.z, npc);
  const dist = Math.max(
    Math.abs(target.x - closest.x),
    Math.abs(target.z - closest.z)
  );
  const impactDelay = 1 + Math.floor((1 + dist) / 3);
  const projKind = isRangedNpc
    ? ProjectileKind.ARROW
    : npc.archetype.combatLevel >= 20
      ? ProjectileKind.EARTH_STRIKE
      : ProjectileKind.WATER_STRIKE;

  world.faceTile(npc, target.x, target.z);
  world.playNpcAnim(npc, isRangedNpc ? 'attack_bow' : 'attack_magic', 2);
  world.broadcastSfx(npc.plane, npc.x, npc.z, isRangedNpc ? 'bow_shoot' : 'magic_cast', 16);

  world.queueProjectile({
    srcX: closest.x,
    srcZ: closest.z,
    dstX: target.x,
    dstZ: target.z,
    plane: npc.plane,
    kind: projKind,
    ticks: impactDelay,
  });

  world.scheduleProjectileImpact({
    impactTick: world.tick + impactDelay,
    attackerKind: 'npc',
    attackerId: npc.id,
    targetKind: 'player',
    targetId: target.id,
    plane: npc.plane,
    style,
    damage: finalDamage,
    hitType: finalDamage > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
    onLand: () => {
      if (target.dead) return;
      target.lastAttackerNpcId = npc.id;
      recordPlayerAttackedBy(world, target.id, 'npc', npc.id);
      target.inCombatUntilTick = world.tick + 17;
      target.skills.hitpoints.boostedLevel = target.currentHp;
      world.sendSkills(target);
      world.broadcastSfx(
        target.plane,
        target.x,
        target.z,
        finalDamage > 0 ? 'magic_hit' : 'magic_splash',
        14
      );
      if (target.currentHp <= 0) {
        startPlayerDeath(world, target);
      } else {
        playPlayerBlockAnim(world, target, 2);
        if (
          target.autoRetaliate &&
          !target.combatTargetId &&
          target.path.length === 0 &&
          !npc.dead
        ) {
          target.combatTargetKind = 'npc';
          target.combatTargetId = npc.id;
        }
      }
    },
  });

  npc.attackDelay = npc.archetype.attackSpeed;
  npc.inCombatUntilTick = world.tick + 17;
}

// ============================================================================
// PHASE 4 NPC TICK LOOP
// ============================================================================

export function tickNpcs(world: WorldHost): void {
  const now = world.tick;
  const toRemove: number[] = [];

  for (const npc of world.npcs.values()) {
    npc.prevX = npc.x;
    npc.prevZ = npc.z;

    // Temporary NPC expiration (e.g., Restless Ghost, Count Draynor)
    if (
      npc.temporary &&
      npc.despawnAtTick !== undefined &&
      now >= npc.despawnAtTick
    ) {
      toRemove.push(npc.id);
      continue;
    }

    // Sheep wool regrowth
    if (npc.sheared && now >= npc.regrowWoolAtTick) {
      npc.sheared = false;
    }

    // Dead & Respawn handling
    if (npc.dead) {
      if (now >= npc.respawnAtTick) {
        if (npc.temporary) {
          toRemove.push(npc.id);
        } else {
          npc.dead = false;
          npc.hp = npc.maxHp;
          npc.currentAttack = npc.archetype.attack;
          npc.currentStrength = npc.archetype.strength;
          npc.currentDefence = npc.archetype.defence;
          npc.combatTargetPlayerId = null;
          npc.damageContributors.clear();
          npc.inCombatUntilTick = 0;
          npc.attackDelay = 0;
          npc.bindUntilTick = 0;
          npc.animId = 'idle';
          npc.animUntilTick = 0;
          npc.facing = npc.spawnFacing;
          world.moveNpc(npc, npc.spawnX, npc.spawnZ, npc.spawnPlane);
          npc.prevX = npc.spawnX;
          npc.prevZ = npc.spawnZ;
          clearNpcMagicState(npc.id);
          clearNpcCombatLock(npc.id);
        }
      }
      continue;
    }

    // Expire finished walk / attack animations back to idle before this tick's actions
    if (
      npc.animId !== 'idle' &&
      npc.animId !== 'death' &&
      now >= npc.animUntilTick
    ) {
      npc.animId = 'idle';
    }

    if (npc.attackDelay > 0) npc.attackDelay--;

    // 1. Active combat behavior
    if (npc.combatTargetPlayerId !== null) {
      const target = world.getPlayerById(npc.combatTargetPlayerId);
      const distFromSpawn = Math.max(
        Math.abs(npc.x - npc.spawnX),
        Math.abs(npc.z - npc.spawnZ)
      );

      if (
        !target ||
        target.dead ||
        target.plane !== npc.plane ||
        distFromSpawn > NPC_LEASH_RANGE ||
        now > npc.inCombatUntilTick + 12
      ) {
        npc.combatTargetPlayerId = null;
        if (distFromSpawn > 1 && now >= npc.bindUntilTick) {
          stepNpcNaiveGreedy(world, npc, npc.spawnX, npc.spawnZ, false);
        }
        continue;
      }

      const closest = getClosestNpcTile(target.x, target.z, npc);
      const distToTarget = Math.max(
        Math.abs(target.x - closest.x),
        Math.abs(target.z - closest.z)
      );

      if (
        npc.archetype.attackStyle === 'magic' ||
        npc.archetype.attackStyle === 'ranged'
      ) {
        const hasLos = world.hasLineOfSight(
          npc.plane,
          closest.x,
          closest.z,
          target.x,
          target.z
        );
        if (distToTarget <= npc.archetype.attackRange && hasLos) {
          world.faceTile(npc, target.x, target.z);
          if (npc.attackDelay === 0) {
            if (
              tryExecuteWave6BossAttack(world, npc, target) ||
              tryExecuteBonusBossAttack(
                world,
                npc,
                target,
                hasAntifireProtection(world, target)
              )
            ) {
              npc.attackDelay = npc.archetype.attackSpeed;
              npc.inCombatUntilTick = world.tick + 17;
            } else {
              executeNpcMagicAttack(world, npc, target);
            }
          }
        } else if (now >= npc.bindUntilTick) {
          stepNpcNaiveGreedy(world, npc, target.x, target.z);
        }
        continue;
      }

      // Melee NPC pursuit & attack (with ranged dragonfire/boss specials so dragons & bosses fight across safespots!)
      if (isOverlappingNpc(target.x, target.z, npc)) {
        if (now >= npc.bindUntilTick) {
          stepNpcNaiveGreedy(world, npc, target.x, target.z, true);
        }
      } else if (
        isMeleeAdjacentToNpc(world, npc.plane, target.x, target.z, npc)
      ) {
        world.faceTile(npc, target.x, target.z);
        if (npc.attackDelay === 0) {
          executeNpcMeleeAttack(world, npc, target);
        }
      } else {
        // Ranged Dragonfire / Jad Telegraphed / Graardor Shockwave / Obor / Bryophyta when chasing or safespotted!
        let attackedRanged = false;
        const hasJadLos =
          npc.archetype.typeId === 'tztok_jad' &&
          distToTarget <= 12 &&
          world.hasLineOfSight(npc.plane, closest.x, closest.z, target.x, target.z);
        const hasLos =
          distToTarget <= 8 &&
          world.hasLineOfSight(npc.plane, closest.x, closest.z, target.x, target.z);
        if (
          (hasJadLos || (hasLos && npc.archetype.typeId === 'general_graardor')) &&
          npc.attackDelay === 0
        ) {
          if (tryExecuteWave6BossAttack(world, npc, target)) {
            npc.attackDelay = npc.archetype.attackSpeed;
            npc.inCombatUntilTick = world.tick + 17;
            attackedRanged = true;
          }
        } else if (
          hasLos &&
          npc.attackDelay === 0 &&
          (npc.archetype.typeId === 'king_black_dragon' ||
            npc.archetype.typeId === 'blue_dragon') &&
          distToTarget <= 7
        ) {
          if (tryExecuteBonusBossAttack(world, npc, target, hasAntifireProtection(world, target))) {
            npc.attackDelay = npc.archetype.attackSpeed;
            npc.inCombatUntilTick = world.tick + 17;
            attackedRanged = true;
          }
        } else if (
          hasLos &&
          npc.attackDelay === 0 &&
          (npc.archetype.typeId === 'elvarg_dragon' ||
            npc.archetype.typeId === 'red_dragon') &&
          distToTarget <= 6
        ) {
          executeNpcDragonfireAttack(world, npc, target);
          attackedRanged = true;
        } else if (
          hasLos &&
          npc.attackDelay === 0 &&
          npc.archetype.typeId === 'obor' &&
          distToTarget <= 6
        ) {
          executeOborRangedAttack(world, npc, target);
          attackedRanged = true;
        } else if (
          hasLos &&
          npc.attackDelay === 0 &&
          npc.archetype.typeId === 'bryophyta' &&
          distToTarget <= 7
        ) {
          executeBryophytaMagicAttack(world, npc, target);
          attackedRanged = true;
        }
        // Only step closer if the boss did NOT fire a ranged attack this tick (prevents 'walk' overwriting attack_magic/attack_crush!)
        if (!attackedRanged && now >= npc.bindUntilTick) {
          stepNpcNaiveGreedy(world, npc, target.x, target.z, true);
        }
      }
      continue;
    }

    // 2. Aggression check (staggered every 2 ticks, bounded to MAX_AGGRO_SCAN = 24 candidates!)
    if (
      npc.archetype.aggressive &&
      npc.archetype.combatLevel > 0 &&
      npc.archetype.aggroRadius > 0 &&
      ((now + npc.id) & 1) === 0
    ) {
      const fastWorld = world as WorldHost & {
        getNearbyPlayers: (
          plane: 0 | 1 | 2,
          x: number,
          z: number,
          radius: number,
          maxCount?: number
        ) => ServerPlayer[];
      };
      const candidates = fastWorld.getNearbyPlayers(
        npc.plane,
        npc.x,
        npc.z,
        npc.archetype.aggroRadius,
        MAX_AGGRO_SCAN
      );
      const len = candidates.length;
      let bestTarget: ServerPlayer | null = null;
      let bestDist = Infinity;

      if (len > 0) {
        const startIdx = len > MAX_AGGRO_SCAN ? (now * 7 + npc.id * 13) % len : 0;
        const scanCount = Math.min(len, MAX_AGGRO_SCAN);
        for (let i = 0; i < scanCount; i++) {
          const p = candidates[(startIdx + i) % len];
          if (p.dead || p.isBot) continue;
          if (p.tutorialStep < 25) continue;
          if (
            npc.ownerPlayerId !== undefined &&
            npc.ownerPlayerId !== null &&
            p.id !== npc.ownerPlayerId
          ) {
            continue;
          }
          if (
            !npc.archetype.alwaysAggressive &&
            p.combatLevel > npc.archetype.combatLevel * 2
          ) {
            continue;
          }
          // Authentic OSRS 10-minute (1,000t) 21x21 area aggression tolerance
          if (
            !npc.archetype.alwaysAggressive &&
            !isPlayerAggroEligibleByTolerance(world, p)
          ) {
            continue;
          }
          // Authentic OSRS Single-Way vs Multi-Combat aggression lock
          if (!canNpcAggroPlayerInCombatZone(world, npc, p)) {
            continue;
          }
          const d = Math.max(Math.abs(p.x - npc.x), Math.abs(p.z - npc.z));
          if (d > npc.archetype.aggroRadius || d >= bestDist) continue;
          if (!world.hasLineOfSight(npc.plane, npc.x, npc.z, p.x, p.z)) continue;
          bestDist = d;
          bestTarget = p;
          if (bestDist <= 1) break;
        }
      }

      if (bestTarget) {
        npc.combatTargetPlayerId = bestTarget.id;
        npc.inCombatUntilTick = now + 17;
        recordNpcAttackedBy(world, npc.id, bestTarget.id);
        continue;
      }
    }

    // 3. Idle random wandering (~18% chance per tick, cardinal fallback when diagonal blocked)
    if (
      npc.archetype.wanderRadius > 0 &&
      now >= npc.bindUntilTick &&
      Math.random() < 0.18
    ) {
      let dx = randInt(-1, 1);
      let dz = randInt(-1, 1);
      if (dx === 0 && dz === 0) {
        const dir = CARDINAL_DIRS[randInt(0, 3)];
        dx = dir[0];
        dz = dir[1];
      }
      const aquaticDuck = isDuckNpc(npc);
      const tryStep = (sx: number, sz: number): boolean => {
        const nx = npc.x + sx;
        const nz = npc.z + sz;
        if (
          Math.abs(nx - npc.spawnX) <= npc.archetype.wanderRadius &&
          Math.abs(nz - npc.spawnZ) <= npc.archetype.wanderRadius &&
          (aquaticDuck
            ? canDuckSwimStep(world, npc, sx, sz)
            : world.canNpcStep(npc.plane, npc.x, npc.z, sx, sz, npc.archetype.size)) &&
          !isFootprintOccupiedByPlayer(world, npc.plane, nx, nz, npc.archetype.size)
        ) {
          world.faceTile(npc, nx, nz);
          world.moveNpc(npc, nx, nz);
          playNpcWalkAnim(world, npc);
          return true;
        }
        return false;
      };
      if (!tryStep(dx, dz) && dx !== 0 && dz !== 0) {
        if (!tryStep(dx, 0)) tryStep(0, dz);
      }
    }
  }

  for (const id of toRemove) {
    clearNpcMagicState(id);
    clearNpcBonusState(id);
    clearNpcCombatLock(id);
    world.removeNpc(id);
  }
}

// ============================================================================
// NPC DEATH, LOOT TABLES & QUEST / TUTORIAL TRIGGERS
// ============================================================================

export function handleNpcKilled(
  world: WorldHost,
  killer: ServerPlayer,
  npc: ServerNpc
): void {
  // Determine top damage contributor for loot ownership
  let winner = killer;
  let topDmg = -1;
  for (const [pid, dmg] of npc.damageContributors.entries()) {
    if (dmg > topDmg) {
      const p = world.getPlayerById(pid);
      if (p) {
        topDmg = dmg;
        winner = p;
      }
    }
  }

  // Active Timed Server Bonus Event multipliers (Wave 16E: Drop Rate & Gold Boost!)
  const dropMult = Math.max(1, world.getActiveBonusMultiplier?.('drop_rate') ?? 1);
  const goldMult = Math.max(1, world.getActiveBonusMultiplier?.('gold_boost') ?? 1);

  // Drop guaranteed items (Bones, Big Bones, Cowhide, Ashes, Feathers, etc.)
  if (npc.archetype.guaranteedDrops) {
    for (const drop of npc.archetype.guaranteedDrops) {
      let qty = randInt(drop.minQty, drop.maxQty);
      if (drop.itemId === 'coins' && goldMult > 1) {
        qty = Math.max(1, Math.round(qty * goldMult));
      }
      if (qty > 0) {
        world.addGroundItem(drop.itemId, qty, npc.plane, npc.x, npc.z, {
          ownerPlayerId: winner.id,
          publicTicks: 100,
          despawnTicks: 200,
        });
      }
    }
  }

  // Roll weighted rare/common drop table (extra rolls when drop_rate bonus event is active!)
  const rareTable = npc.archetype.rareDrops;
  if (rareTable && rareTable.length > 0) {
    let totalWeight = 0;
    for (const entry of rareTable) totalWeight += entry.weight;
    if (totalWeight > 0) {
      const guaranteedRolls = Math.floor(dropMult);
      const bonusRoll = Math.random() < dropMult - guaranteedRolls ? 1 : 0;
      const totalRolls = Math.min(10, guaranteedRolls + bonusRoll);
      for (let r = 0; r < totalRolls; r++) {
        let roll = Math.random() * totalWeight;
        for (const entry of rareTable) {
          roll -= entry.weight;
          if (roll <= 0) {
            let qty = randInt(entry.minQty, entry.maxQty);
            if (entry.itemId === 'coins' && goldMult > 1) {
              qty = Math.max(1, Math.round(qty * goldMult));
            }
            if (qty > 0) {
              world.addGroundItem(entry.itemId, qty, npc.plane, npc.x, npc.z, {
                ownerPlayerId: winner.id,
                publicTicks: 100,
                despawnTicks: 200,
              });
            }
            break;
          }
        }
      }
    }
  }

  // Bonus Beginner Clue Scrolls & Elemental Runecrafting Talismans (5 Altars!)
  rollBonusClueAndTalismanDrops(world, winner, npc);

  // Quest kill hooks (Count Draynor, Delrith, Elvarg, Melzar's Maze, Wormbrain, Draynor Manor)
  onQuestNpcKilled(world, winner, npc);

  // Tutorial Island Giant Rat kill hook (Melee step 19 & Ranged step 20)
  if (npc.archetype.typeId === 'giant_rat' && winner.tutorialStep < 25) {
    const lastStyle = getNpcLastHitStyle(npc.id) ?? 'melee';
    if (lastStyle === 'melee' || lastStyle === 'ranged') {
      world.notifyTutorialEvent(winner, {
        kind: 'rat_killed',
        style: lastStyle,
      });
    }
  }

  if (npc.temporary) {
    npc.respawnAtTick = world.tick + 4;
  }

  npc.damageContributors.clear();
  clearNpcMagicState(npc.id);
  clearNpcBonusState(npc.id);
  clearNpcCombatLock(npc.id);
}

/** Cleans per-session NPC interaction maps (Essence return coords, Stronghold door, tutor cooldowns) on disconnect. */
export function clearPlayerNpcState(playerId: number): void {
  essenceReturnCoords.delete(playerId);
  pendingStrongholdDoor.delete(playerId);
  const prefix = `${playerId}:`;
  for (const key of tutorClaimTick.keys()) {
    if (key.startsWith(prefix)) tutorClaimTick.delete(key);
  }
}

// ============================================================================
// RUNE ESSENCE MINE TELEPORT (AUBURY & ARCHMAGE SEDRIDOR)
// ============================================================================

const essenceReturnCoords = new Map<
  number,
  { plane: 0 | 1 | 2; x: number; z: number }
>();

export function teleportToRuneEssenceMine(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): boolean {
  if ((player.quests.rune_mysteries ?? 0) < 4) {
    world.addChat(
      player,
      'Complete the Rune Mysteries quest to unlock the Rune Essence Mine teleport!'
    );
    return true;
  }
  // Canonical 1:1.02 Rune Essence Mine portal anchor (guaranteed walkable inside CAVERN_REGION_BOUNDS)
  const destPlane = DUNGEON_PORTALS.runeEssenceMine.entry.plane;
  const destX = DUNGEON_PORTALS.runeEssenceMine.entry.x;
  const destZ = DUNGEON_PORTALS.runeEssenceMine.entry.z;

  essenceReturnCoords.set(player.id, {
    plane: player.plane,
    x: player.x,
    z: player.z,
  });

  world.queueOverhead(
    {
      entityKind: 1,
      entityId: npc.id,
      text: 'Senventior disthine molenko!',
      color: 0,
      effect: 0,
    },
    npc.plane,
    npc.x,
    npc.z
  );
  world.playNpcAnim(npc, 'attack_magic', 2);
  world.playPlayerAnim(player, 'teleport_cast', 3);
  world.sendSfx(player, 'teleport');
  world.teleportPlayer(player, destPlane, destX, destZ);
  world.addChat(
    player,
    `${npc.archetype.name} chants "Senventior disthine molenko!" and teleports you to the Rune Essence Mine!`
  );
  world.savePlayerDirty(player);
  return true;
}

export function returnFromRuneEssenceMine(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  const ret = essenceReturnCoords.get(player.id);
  if (!ret) return false;
  essenceReturnCoords.delete(player.id);
  world.playPlayerAnim(player, 'teleport_cast', 3);
  world.sendSfx(player, 'teleport');
  world.teleportPlayer(player, ret.plane, ret.x, ret.z);
  world.addChat(player, 'The portal returns you to the surface.');
  world.savePlayerDirty(player);
  return true;
}

// ============================================================================
// LUMBRIDGE COMBAT TUTORS, MAKEOVER SALONS & STRONGHOLD QUIZ DOORS
// ============================================================================

const tutorClaimTick = new Map<string, number>(); // `${playerId}:${tutorId}` -> tick

function handleCombatTutorClaim(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  tutorKey: 'harlan' | 'nemarti' | 'mikasi'
): void {
  const key = `${player.id}:${tutorKey}`;
  const last = tutorClaimTick.get(key) ?? -999999;
  if (world.tick - last < 3000) {
    world.addChat(
      player,
      'You can only claim free training supplies once every 30 minutes.'
    );
    return;
  }

  if (tutorKey === 'harlan') {
    const swordId = ITEMS_BY_ID.training_sword ? 'training_sword' : 'bronze_sword';
    const shieldId = ITEMS_BY_ID.training_shield ? 'training_shield' : 'wooden_shield';
    if (
      world.countItem(player, swordId) > 0 ||
      player.equipment.weapon?.itemId === swordId
    ) {
      world.addChat(player, 'You already have a training sword!');
      return;
    }
    world.giveItem(player, swordId, 1, { dropIfFull: true });
    world.giveItem(player, shieldId, 1, { dropIfFull: true });
    world.addChat(player, 'Harlan hands you a Training Sword and Shield.');
  } else if (tutorKey === 'nemarti') {
    const bowId = ITEMS_BY_ID.training_bow ? 'training_bow' : 'shortbow';
    const arrowId = ITEMS_BY_ID.training_arrows ? 'training_arrows' : 'bronze_arrow';
    if (
      world.countItem(player, bowId) > 0 ||
      player.equipment.weapon?.itemId === bowId
    ) {
      world.addChat(player, 'You already have a training bow!');
      return;
    }
    world.giveItem(player, bowId, 1, { dropIfFull: true });
    world.giveItem(player, arrowId, 25, { dropIfFull: true });
    world.addChat(player, 'Nemarti hands you a Training Bow and 25 arrows.');
  } else {
    if (
      world.countItem(player, 'air_rune') > 0 ||
      world.countItem(player, 'mind_rune') > 0
    ) {
      world.addChat(player, 'You already carry runes — use those first!');
      return;
    }
    world.giveItem(player, 'air_rune', 30, { dropIfFull: true });
    world.giveItem(player, 'mind_rune', 30, { dropIfFull: true });
    world.addChat(player, 'Mikasi hands you 30 Air Runes and 30 Mind Runes.');
  }

  tutorClaimTick.set(key, world.tick);
  world.sendInventory(player);
  world.recalcWeight(player);
  world.savePlayerDirty(player);
}

const STRONGHOLD_QUIZZES: readonly {
  question: string;
  options: readonly string[];
  correctIndex: number;
}[] = [
  {
    question: 'What should you do if another player asks for your password?',
    options: [
      'Tell them right away',
      'Never give out your password and report them',
      'Share it only if they say they are a moderator',
    ],
    correctIndex: 1,
  },
  {
    question: 'Someone offers to double your coins or trim your armour for free. What should you do?',
    options: [
      'Decline — it is a classic scam!',
      'Hand over your Rune Platebody immediately',
      'Drop your items to prove trust',
    ],
    correctIndex: 0,
  },
  {
    question: 'How should you keep your account safe on a shared computer?',
    options: [
      'Leave yourself logged in',
      'Always log out completely when you step away',
      'Save your password in public chat',
    ],
    correctIndex: 1,
  },
  {
    question: 'Will an Open OldRune Moderator ever ask for your password?',
    options: [
      'Yes, for account checks',
      'Only on weekends',
      'No, NEVER!',
    ],
    correctIndex: 2,
  },
];

const pendingStrongholdDoor = new Map<
  number,
  { doorId: number; correctIndex: number; destX: number; destZ: number; plane: 0 | 1 | 2 }
>();

export function openStrongholdQuizDoor(
  world: WorldHost,
  player: ServerPlayer,
  doorId: number,
  floor: 1 | 2 | 3 | 4,
  destX: number,
  destZ: number,
  plane: 0 | 1 | 2
): void {
  const quiz = STRONGHOLD_QUIZZES[(doorId + world.tick) % STRONGHOLD_QUIZZES.length];
  pendingStrongholdDoor.set(player.id, {
    doorId,
    correctIndex: quiz.correctIndex,
    destX,
    destZ,
    plane,
  });
  world.sendJson(player, {
    t: 'stronghold_quiz_open',
    doorId,
    floor,
    question: quiz.question,
    options: [...quiz.options],
  });
}

export function handleStrongholdAnswer(
  world: WorldHost,
  player: ServerPlayer,
  doorId: number,
  optionIndex: number
): boolean {
  const pending = pendingStrongholdDoor.get(player.id);
  if (!pending || pending.doorId !== doorId) {
    world.addChat(player, 'You need to approach a Stronghold gate first.');
    return true;
  }
  pendingStrongholdDoor.delete(player.id);
  if (optionIndex === pending.correctIndex) {
    world.teleportPlayer(player, pending.plane, pending.destX, pending.destZ);
    world.sendSfx(player, 'door_open');
    world.addChat(player, 'Correct! The Stronghold gate swings open for you.');
  } else {
    world.addChat(
      player,
      'Incorrect! The guardian of the Stronghold refuses you passage.',
      'alert'
    );
  }
  return true;
}

export function handleMakeoverSalon(
  world: WorldHost,
  player: ServerPlayer,
  mode: 'hair' | 'clothes' | 'makeover',
  appearance: PlayerAppearance
): boolean {
  if (player.dead || player.activeTradeId) return true;
  const cost = mode === 'hair' ? 2000 : mode === 'clothes' ? 500 : 3000;
  if (world.countItem(player, 'coins') < cost) {
    world.addChat(
      player,
      `You need ${cost.toLocaleString()} coins for that makeover.`
    );
    return true;
  }
  const removed = world.removeItem(player, 'coins', cost);
  if (removed < cost) {
    if (removed > 0) world.giveItem(player, 'coins', removed, { dropIfFull: false });
    world.addChat(player, `You need ${cost.toLocaleString()} coins.`);
    return true;
  }
  player.appearance = {
    gender: appearance.gender === 1 ? 1 : 0,
    hairStyle: Math.max(0, Math.min(7, Math.floor(appearance.hairStyle || 0))),
    beardStyle: Math.max(0, Math.min(3, Math.floor(appearance.beardStyle || 0))),
    torsoStyle: Math.max(0, Math.min(3, Math.floor(appearance.torsoStyle || 0))),
    legsStyle: Math.max(0, Math.min(3, Math.floor(appearance.legsStyle || 0))),
    skinColor: Math.max(0, Math.min(7, Math.floor(appearance.skinColor || 0))),
    hairColor: Math.max(0, Math.min(15, Math.floor(appearance.hairColor || 0))),
    torsoColor: Math.max(0, Math.min(7, Math.floor(appearance.torsoColor || 0))),
    legsColor: Math.max(0, Math.min(7, Math.floor(appearance.legsColor || 0))),
    feetColor: Math.max(0, Math.min(7, Math.floor(appearance.feetColor || 0))),
  };
  player.metaVersion++;
  world.sendInventory(player);
  world.sendJson(player, {
    t: 'state_sync',
    state: { appearance: player.appearance },
  });
  world.sendSfx(player, 'coins');
  world.addChat(player, 'Your fresh new look is complete!');
  world.savePlayerDirty(player, true);
  return true;
}

// ============================================================================
// PORT SARIM <-> KARAMJA SHIP CHARTER (30 GP)
// ============================================================================

export function handleShipCharterFare(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): boolean {
  const typeId = npc.archetype.typeId;
  if (typeId === 'captain_ned') {
    if ((player.quests.dragon_slayer ?? 0) < 4) {
      world.addChat(
        player,
        'Talk to Captain Ned after recovering the Crandor Map and repairing the Lady Lumbridge!'
      );
      openNpcDialogue(world, player, npc);
      return true;
    }
    world.teleportPlayer(
      player,
      CRANDOR_DOCK.plane,
      CRANDOR_DOCK.x,
      CRANDOR_DOCK.z
    );
    world.sendSfx(player, 'teleport');
    world.addChat(
      player,
      'Captain Ned steers the Lady Lumbridge across the treacherous reef to Crandor Island!'
    );
    world.savePlayerDirty(player);
    return true;
  }
  if (typeId === 'captain_tock') {
    const atCorsair = player.x < 140 && player.z > 920;
    const dest = atCorsair ? PORT_SARIM_DOCK : CORSAIR_DOCK;
    world.teleportPlayer(player, dest.plane, dest.x, dest.z);
    world.sendSfx(player, 'teleport', dest.x, dest.z);
    world.addChat(
      player,
      atCorsair
        ? 'Captain Tock sails you back to Port Sarim!'
        : 'Captain Tock sails you across the southern sea to Corsair Cove!'
    );
    world.savePlayerDirty(player);
    return true;
  }
  if (typeId !== 'seaman_lorris' && typeId !== 'customs_officer') return false;

  const goingToKaramja = typeId === 'seaman_lorris';
  const fare = 30;
  const coins = world.countItem(player, 'coins');

  if (goingToKaramja) {
    if (coins < fare) {
      world.addChat(
        player,
        'You need 30 coins to pay Seaman Lorris for the voyage to Karamja.'
      );
      return true;
    }
    world.removeItem(player, 'coins', fare);
    world.sendInventory(player);
    world.teleportPlayer(
      player,
      KARAMJA_DOCK.plane,
      KARAMJA_DOCK.x,
      KARAMJA_DOCK.z
    );
    world.sendSfx(player, 'teleport');
    world.addChat(
      player,
      'You pay 30 coins, board the ship, and sail across the sea to Karamja!'
    );
    world.savePlayerDirty(player);
    return true;
  }

  // Customs Officer (Karamja -> Port Sarim): 30 gp if carried, or free return passage so players never strand!
  if (coins >= fare) {
    world.removeItem(player, 'coins', fare);
    world.sendInventory(player);
    world.addChat(
      player,
      'You pay 30 coins, board the ship, and sail across the sea back to Port Sarim!'
    );
  } else {
    world.addChat(
      player,
      'You board the return ship and sail across the sea back to Port Sarim!'
    );
  }
  world.teleportPlayer(
    player,
    PORT_SARIM_DOCK.plane,
    PORT_SARIM_DOCK.x,
    PORT_SARIM_DOCK.z
  );
  world.sendSfx(player, 'teleport');
  world.savePlayerDirty(player);
  return true;
}

// ============================================================================
// MULTI-OPTION NPC DIALOGUE SYSTEM
// ============================================================================

const CITIZEN_QUIPS: readonly string[] = [
  'Hello there! Fine weather in Gielinor today.',
  'I heard the Grand Exchange in Varrock is bustling with traders.',
  'Watch out for the Dark Wizards south of Varrock!',
  'Have you visited Lumbridge Castle rooftop bank? Quite a view!',
  'Seaman Lorris at Port Sarim sails to Karamja Island for just 30 coins.',
  'Beware crossing the Wilderness ditch north of Edgeville and Varrock!',
];

export function openNpcDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): void {
  world.faceTile(player, npc.x, npc.z);
  world.faceTile(npc, player.x, player.z);

  // 1. Tutorial Island Instructors
  const tutStep = buildTutorialNpcDialogue(world, player, npc);
  if (tutStep) {
    world.sendDialogue(player, tutStep);
    return;
  }

  // 1b. Death (Grim Reaper at Lumbridge Church Graveyard)
  const deathStep = buildDeathNpcDialogue(world, player, npc);
  if (deathStep) {
    world.sendDialogue(player, deathStep);
    return;
  }

  // 2. Quest NPCs (Cook, Fred, Generals, Aereck, Urhney, Ghost, Duke, Sedridor, Aubury, Morgan, Harlow)
  const questStep = buildQuestNpcDialogue(world, player, npc);
  if (questStep) {
    world.sendDialogue(player, questStep);
    return;
  }

  const arch = npc.archetype;

  // 3. Bankers
  if (arch.isBanker) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: ['Good day, how may I help you?'],
      options: [
        { id: 'open_bank', label: "I'd like to access my bank account, please." },
        { id: 'bye', label: 'Never mind.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'open_bank') {
          openBank(world, player);
        }
      },
    });
    return;
  }

  // 4. Grand Exchange Clerks
  if (arch.isGeClerk) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Welcome to the Grand Exchange!',
        'Would you like to buy or sell items on the open market?',
      ],
      options: [
        { id: 'open_ge', label: "I'd like to set up trade offers please." },
        { id: 'info', label: 'Tell me about the Grand Exchange.' },
        { id: 'bye', label: 'No thank you.' },
      ],
      onOption: (optId) => {
        if (optId === 'open_ge') {
          world.sendDialogue(player, null);
          openGrandExchange(world, player);
        } else if (optId === 'info') {
          world.sendDialogue(player, {
            npcId: npc.id,
            npcName: arch.name,
            npcModelId: arch.modelId,
            lines: [
              'You have 6 offer slots to place Buy and Sell limit orders.',
              'Matching player orders execute automatically with price-time priority!',
            ],
          });
        } else {
          world.sendDialogue(player, null);
        }
      },
    });
    return;
  }

  // 5. Ellis the Tanner
  if (arch.isTanner) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Greetings friend! I am a manufacturer of leather.',
        'I can tan cowhides into Soft Leather (1 gp) or Hard Leather (3 gp).',
      ],
      options: [
        { id: 'tan', label: 'Yes please, tan my hides.' },
        { id: 'bye', label: 'No thanks.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'tan') {
          openTanningInterface(world, player);
        }
      },
    });
    return;
  }

  // 6. Al Kharid Border Guards (10 gp Toll Gate — FREE after Prince Ali Rescue!)
  if (arch.typeId === 'border_guard') {
    const princeAliDone = (player.quests.prince_ali_rescue ?? 0) >= 5;
    if (princeAliDone) {
      const gate = getTollGateWall(world.map);
      const gateX = gate ? gate.x : npc.x;
      const gateZ = gate ? gate.z : npc.z;
      const destX = player.x <= gateX ? gateX + 2 : gateX - 1;
      world.teleportPlayer(player, 0, destX, gateZ);
      world.addChat(
        player,
        'You may pass for free, friend of Prince Ali!'
      );
      world.sendSfx(player, 'door_open');
      return;
    }
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Halt! You must pay a toll of 10 gold coins to pass through the Al Kharid gate.',
      ],
      options: [
        { id: 'pay', label: 'Yes, OK. (Pay 10 coins)' },
        { id: 'no', label: 'No thank you, I will walk around.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'pay') {
          if (world.countItem(player, 'coins') < 10) {
            world.addChat(player, 'Oh dear, you do not have 10 coins.');
            return;
          }
          const removed = world.removeItem(player, 'coins', 10);
          if (removed < 10) {
            if (removed > 0) world.giveItem(player, 'coins', removed, { dropIfFull: false });
            world.addChat(player, 'Oh dear, you do not have 10 coins.');
            return;
          }
          world.sendInventory(player);
          const gate = getTollGateWall(world.map);
          const gateX = gate ? gate.x : npc.x;
          const gateZ = gate ? gate.z : npc.z;
          const destX = player.x <= gateX ? gateX + 2 : gateX - 1;
          world.teleportPlayer(player, 0, destX, gateZ);
          world.addChat(player, 'You pay the guard 10 coins and pass through the gate.');
          world.sendSfx(player, 'door_open');
        }
      },
    });
    return;
  }

  // 6a. Lumbridge Combat Tutors (Harlan, Nemarti, Mikasi) & Makeover Salons
  if (
    arch.typeId === 'harlan' ||
    arch.typeId === 'nemarti' ||
    arch.typeId === 'mikasi'
  ) {
    const tutorKey = arch.typeId;
    const supplyLabel =
      tutorKey === 'harlan'
        ? 'Claim free Training Sword & Shield'
        : tutorKey === 'nemarti'
          ? 'Claim free Training Bow & 25 Arrows'
          : 'Claim free 30 Air & 30 Mind Runes';
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        `Greetings, adventurer! I am ${arch.name}, Lumbridge combat tutor.`,
        'I can hand out free starter training gear if your hands are empty.',
      ],
      options: [
        { id: 'claim', label: supplyLabel },
        { id: 'bye', label: 'No thanks.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'claim') {
          handleCombatTutorClaim(world, player, npc, tutorKey);
        }
      },
    });
    return;
  }

  if (
    arch.typeId === 'hairdresser' ||
    arch.typeId === 'thessalia' ||
    arch.typeId === 'makeover_mage'
  ) {
    const mode: 'hair' | 'clothes' | 'makeover' =
      arch.typeId === 'hairdresser'
        ? 'hair'
        : arch.typeId === 'thessalia'
          ? 'clothes'
          : 'makeover';
    const costGp = mode === 'hair' ? 2000 : mode === 'clothes' ? 500 : 3000;
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        `Welcome! Ready for a stylish new look? My services cost ${costGp.toLocaleString()} coins.`,
      ],
      options: [
        { id: 'open_salon', label: `Yes please! (${costGp.toLocaleString()} gp)` },
        { id: 'bye', label: 'Not today.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'open_salon') {
          world.sendJson(player, {
            t: 'makeover_salon_open',
            mode,
            costGp,
            appearance: player.appearance,
          });
        }
      },
    });
    return;
  }

  // 6b. Port Sarim <-> Karamja Ship Charters (Seaman Lorris & Customs Officer)
  if (arch.typeId === 'seaman_lorris') {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Do you want to go on a trip to Karamja Island?',
        'The trip will cost you 30 coins — great lobster fishing and volcano adventures await!',
      ],
      options: [
        { id: 'sail', label: 'Yes please. (Pay 30 coins)' },
        { id: 'no', label: 'No, thank you.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'sail') {
          handleShipCharterFare(world, player, npc);
        }
      },
    });
    return;
  }

  if (arch.typeId === 'customs_officer') {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Can I help you? Ready to sail back to Port Sarim on the mainland?',
        'Standard passage is 30 coins (or free if your pockets are empty).',
      ],
      options: [
        { id: 'sail', label: 'Yes please, take me back to Port Sarim.' },
        { id: 'no', label: 'Not yet, I want to explore Karamja.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'sail') {
          handleShipCharterFare(world, player, npc);
        }
      },
    });
    return;
  }

  // 6c. White Knights of Falador & Edgeville Monastery Monks
  if (arch.typeId === 'white_knight') {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Greetings, citizen! The White Knights guard Falador and the Dwarven Mine.',
        'Keep the peace within these gleaming white walls.',
      ],
    });
    return;
  }

  if (arch.typeId === 'monk') {
    // Authentic Paterdomus Temple P1 Abbey Cell — Drezel!
    if (npc.plane === 1 && npc.x >= 645 && npc.x <= 675 && npc.z >= 520 && npc.z <= 550) {
      world.sendDialogue(player, {
        npcId: npc.id,
        npcName: 'Drezel',
        npcModelId: arch.modelId,
        lines: [
          'Saradomin bless you, adventurer! The Zamorakians locked me in this upper abbey cell above Paterdomus Temple.',
          'Keep the River Salve barrier blessed — beyond the eastern bridge lie the haunted Barrows Crypts and the Morytania Slayer Tower!',
        ],
      });
      return;
    }
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Peace be with you, traveller. Feel free to pray at our monastery altar.',
        'Take care if you venture north across the Wilderness ditch!',
      ],
    });
    return;
  }

  // 7. Shopkeepers (supports all 57 authentic F2P shops via archetype.shopId or SHOP_KEEPER_TO_SHOP_ID!)
  const resolvedShopId = resolveShopIdForNpc(arch.typeId, arch.shopId);
  if (resolvedShopId) {
    const shopId = resolvedShopId;
    const champQp = Math.min(32, MAX_QUEST_POINTS);
    const extraLine =
      arch.typeId === 'shop_champions_guild' ||
      shopId === 'champions_guild' ||
      shopId === 'scavvo_rune' ||
      shopId === 'scavvo_rune_store' ||
      shopId === 'valaine_champions'
        ? `Only champions with at least ${champQp} Quest Points may browse my wares! (You have ${player.questPoints} QP.)`
        : 'Can I help you at all?';
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [extraLine],
      options: [
        { id: 'shop', label: 'Yes please. What are you selling?' },
        { id: 'bye', label: 'No thanks.' },
      ],
      onOption: (optId) => {
        world.sendDialogue(player, null);
        if (optId === 'shop') {
          openShop(world, player, shopId);
        }
      },
    });
    return;
  }

  // 8. Wise Old Man (Draynor Village) — Quest summary + Level 99 Capes of Accomplishment (20 playable skills)
  if (arch.typeId === 'wise_old_man') {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        `Ah, welcome ${player.displayName}! You currently hold ${player.questPoints} out of ${MAX_QUEST_POINTS} Quest Points.`,
        player.questPoints >= MAX_QUEST_POINTS
          ? 'Remarkable! You have completed every single classic F2P quest in Gielinor!'
          : 'Seek adventure across Lumbridge, Varrock, Draynor, Falador, Wizards\' Tower, and Ice Mountain — legendary quests await!',
      ],
      options: [
        { id: 'skillcapes', label: 'Capes of Accomplishment (Level 99 Skillcapes - 99,000 gp)' },
        { id: 'bye', label: 'Just passing through, thank you.' },
      ],
      onOption: (optId) => {
        if (optId === 'skillcapes') {
          openWiseOldManSkillcapeMenu(world, player, npc, 0);
        } else {
          world.sendDialogue(player, null);
        }
      },
    });
    return;
  }

  // 8b. Hans (Lumbridge Castle Courtyard) — Free reclaimable Explorer's ring 1 after all 4 classic Lumbridge quests
  if (arch.typeId === 'hans') {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        `Hello there, ${player.displayName}! I'm Hans, servant of Lumbridge Castle.`,
        "I've been walking these grounds for as long as anyone can remember. Can I help you with anything?",
      ],
      options: [
        { id: 'explorers_ring', label: "Ask about the Explorer's ring 1 (Lumbridge quests)" },
        { id: 'castle_info', label: 'Who lives in Lumbridge Castle?' },
        { id: 'bye', label: 'Goodbye.' },
      ],
      onOption: (optId) => {
        if (optId === 'explorers_ring') {
          handleHansExplorersRingClaim(world, player, npc);
        } else if (optId === 'castle_info') {
          world.sendDialogue(player, {
            npcId: npc.id,
            npcName: arch.name,
            npcModelId: arch.modelId,
            lines: [
              'Duke Horacio rules from the first floor, our hardworking Cook tends the kitchen on the ground floor, and the Bank sits at the very top of the castle!',
            ],
          });
        } else {
          world.sendDialogue(player, null);
        }
      },
    });
    return;
  }

  // 9. Citizens & Farmers
  const quip = CITIZEN_QUIPS[Math.floor(Math.random() * CITIZEN_QUIPS.length)];
  const step: ActiveDialogueStep = {
    npcId: npc.id,
    npcName: arch.name,
    npcModelId: arch.modelId,
    lines: [quip],
  };
  world.sendDialogue(player, step);
}

export function handleDialogueMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'dialogue_continue') {
    const ctx = player.activeDialogue;
    if (!ctx) return true;
    if (player.dead || player.activeTradeId) {
      world.sendDialogue(player, null);
      return true;
    }

    const prevCurrent = ctx.current;
    if (prevCurrent.npcId !== undefined) {
      const npc = world.getNpcById(prevCurrent.npcId);
      if (!npc || !isNearNpc(player, npc, 6)) {
        world.sendDialogue(player, null);
        return true;
      }
    }
    if (prevCurrent.onContinue) {
      prevCurrent.onContinue();
      // If callback opened a new dialogue step, leave it active
      if (player.activeDialogue && player.activeDialogue.current !== prevCurrent) {
        return true;
      }
    }

    if (ctx.queue.length > 0) {
      const next = ctx.queue.shift()!;
      world.sendDialogue(player, next, ctx.queue);
    } else {
      world.sendDialogue(player, null);
    }
    return true;
  }

  if (msg.t === 'dialogue_option') {
    const ctx = player.activeDialogue;
    if (!ctx) return true;
    if (player.dead || player.activeTradeId) {
      world.sendDialogue(player, null);
      return true;
    }

    const prevCurrent = ctx.current;
    if (prevCurrent.npcId !== undefined) {
      const npc = world.getNpcById(prevCurrent.npcId);
      if (!npc || !isNearNpc(player, npc, 6)) {
        world.sendDialogue(player, null);
        return true;
      }
    }
    // Strictly reject forged optionIds not offered by the active dialogue step!
    if (
      typeof msg.optionId !== 'string' ||
      !prevCurrent.options ||
      !prevCurrent.options.some((o) => o.id === msg.optionId)
    ) {
      return true;
    }

    if (prevCurrent.onOption) {
      prevCurrent.onOption(msg.optionId);
      if (player.activeDialogue && player.activeDialogue.current !== prevCurrent) {
        return true;
      }
    }

    if (player.activeDialogue === ctx) {
      if (ctx.queue.length > 0) {
        const next = ctx.queue.shift()!;
        world.sendDialogue(player, next, ctx.queue);
      } else {
        world.sendDialogue(player, null);
      }
    }
    return true;
  }

  if (msg.t === 'stronghold_answer') {
    return handleStrongholdAnswer(world, player, msg.doorId, msg.optionIndex);
  }

  if (msg.t === 'makeover_salon') {
    return handleMakeoverSalon(world, player, msg.mode, msg.appearance);
  }

  if (msg.t === 'dialogue_input') {
    // Generic text/numeric prompt input acknowledgment
    if (player.activeDialogue) {
      world.sendDialogue(player, null);
    }
    return true;
  }

  return false;
}

// ============================================================================
// CAPES OF ACCOMPLISHMENT (WISE OLD MAN) & EXPLORER'S RING 1 (HANS)
// ============================================================================

export const SKILLCAPE_PRICE_GP = 99_000;

/**
 * All 20 playable Level-99 Skillcapes sold by the Wise Old Man in Draynor Village.
 * Future skills (`farming_cape`, `hunter_cape`, `construction_cape`) stay unpurchasable until launch.
 */
export const PLAYABLE_SKILLCAPES: readonly {
  skill: SkillId;
  capeId: string;
  label: string;
}[] = [
  { skill: 'attack', capeId: 'attack_cape', label: 'Attack cape' },
  { skill: 'strength', capeId: 'strength_cape', label: 'Strength cape' },
  { skill: 'defence', capeId: 'defence_cape', label: 'Defence cape' },
  { skill: 'hitpoints', capeId: 'hitpoints_cape', label: 'Hitpoints cape' },
  { skill: 'ranged', capeId: 'ranged_cape', label: 'Ranged cape' },
  { skill: 'prayer', capeId: 'prayer_cape', label: 'Prayer cape' },
  { skill: 'magic', capeId: 'magic_cape', label: 'Magic cape' },
  { skill: 'cooking', capeId: 'cooking_cape', label: 'Cooking cape' },
  { skill: 'woodcutting', capeId: 'woodcutting_cape', label: 'Woodcutting cape' },
  { skill: 'fletching', capeId: 'fletching_cape', label: 'Fletching cape' },
  { skill: 'fishing', capeId: 'fishing_cape', label: 'Fishing cape' },
  { skill: 'firemaking', capeId: 'firemaking_cape', label: 'Firemaking cape' },
  { skill: 'crafting', capeId: 'crafting_cape', label: 'Crafting cape' },
  { skill: 'smithing', capeId: 'smithing_cape', label: 'Smithing cape' },
  { skill: 'mining', capeId: 'mining_cape', label: 'Mining cape' },
  { skill: 'herblore', capeId: 'herblore_cape', label: 'Herblore cape' },
  { skill: 'agility', capeId: 'agility_cape', label: 'Agility cape' },
  { skill: 'thieving', capeId: 'thieving_cape', label: 'Thieving cape' },
  { skill: 'slayer', capeId: 'slayer_cape', label: 'Slayer cape' },
  { skill: 'runecrafting', capeId: 'runecraft_cape', label: 'Runecraft cape' },
];

export const EXPLORERS_RING_REQUIRED_QUESTS: readonly QuestId[] = [
  'cooks_assistant',
  'sheep_shearer',
  'restless_ghost',
  'rune_mysteries',
];

function openWiseOldManSkillcapeMenu(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  page: number
): void {
  const arch = npc.archetype;
  const mastered = PLAYABLE_SKILLCAPES.filter(
    (entry) => (player.skills[entry.skill]?.level ?? 1) >= 99 && Boolean(ITEMS_BY_ID[entry.capeId])
  );

  if (mastered.length === 0) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        'Capes of Accomplishment are worn only by true masters of their craft!',
        `Reach Level 99 in any of the 20 skills of Gielinor, then return with ${SKILLCAPE_PRICE_GP.toLocaleString()} coins to claim your Skillcape.`,
      ],
    });
    return;
  }

  const pageSize = 4;
  const totalPages = Math.max(1, Math.ceil(mastered.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const slice = mastered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const options: { id: string; label: string }[] = slice.map((entry) => ({
    id: `buy_${entry.capeId}`,
    label: `Buy ${entry.label} (${SKILLCAPE_PRICE_GP.toLocaleString()} gp)`,
  }));
  if (safePage + 1 < totalPages) {
    options.push({ id: 'next_page', label: `More Skillcapes (Page ${safePage + 2}/${totalPages}) ->` });
  }
  if (safePage > 0) {
    options.push({ id: 'prev_page', label: `<- Previous Page (${safePage}/${totalPages})` });
  }
  options.push({ id: 'close', label: 'Never mind.' });

  world.sendDialogue(player, {
    npcId: npc.id,
    npcName: arch.name,
    npcModelId: arch.modelId,
    lines: [
      `Splendid! You have mastered ${mastered.length} skill${mastered.length === 1 ? '' : 's'} to Level 99.`,
      `Which Cape of Accomplishment would you like to buy for ${SKILLCAPE_PRICE_GP.toLocaleString()} coins?`,
    ],
    options,
    onOption: (optId) => {
      if (optId === 'next_page') {
        openWiseOldManSkillcapeMenu(world, player, npc, safePage + 1);
        return;
      }
      if (optId === 'prev_page') {
        openWiseOldManSkillcapeMenu(world, player, npc, safePage - 1);
        return;
      }
      if (!optId.startsWith('buy_')) {
        world.sendDialogue(player, null);
        return;
      }
      const capeId = optId.slice(4);
      const entry = PLAYABLE_SKILLCAPES.find((e) => e.capeId === capeId);
      if (!entry || (player.skills[entry.skill]?.level ?? 1) < 99) {
        world.sendDialogue(player, {
          npcId: npc.id,
          npcName: arch.name,
          npcModelId: arch.modelId,
          lines: ['You must hold Level 99 in that skill to purchase its Cape of Accomplishment.'],
        });
        return;
      }
      const coins = world.countItem(player, 'coins', { includeNoted: false });
      if (coins < SKILLCAPE_PRICE_GP) {
        world.sendDialogue(player, {
          npcId: npc.id,
          npcName: arch.name,
          npcModelId: arch.modelId,
          lines: [
            `A ${entry.label} costs ${SKILLCAPE_PRICE_GP.toLocaleString()} coins. Bring the coins in your inventory and I shall gladly bestow it upon you!`,
          ],
        });
        return;
      }
      const exactCoinsFreesSlot = coins === SKILLCAPE_PRICE_GP ? 1 : 0;
      if (world.freeInventorySlots(player) + exactCoinsFreesSlot < 1) {
        world.sendDialogue(player, {
          npcId: npc.id,
          npcName: arch.name,
          npcModelId: arch.modelId,
          lines: ['Your inventory is full! Clear at least one space and speak to me again.'],
        });
        return;
      }

      const removed = world.removeItem(player, 'coins', SKILLCAPE_PRICE_GP, { noted: false });
      if (removed < SKILLCAPE_PRICE_GP) {
        world.sendDialogue(player, null);
        return;
      }
      world.giveItem(player, entry.capeId, 1);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendSfx(player, 'quest_complete', player.x, player.z);
      world.addChat(
        player,
        `Congratulations! You purchased the ${entry.label} from the Wise Old Man for ${SKILLCAPE_PRICE_GP.toLocaleString()} gp!`,
        'milestone'
      );
      world.savePlayerDirty(player, true);
      world.sendDialogue(player, {
        npcId: npc.id,
        npcName: arch.name,
        npcModelId: arch.modelId,
        lines: [`Wear your ${entry.label} with pride, ${player.displayName}!`],
      });
    },
  });
}

function hasExplorersRingAnywhere(world: WorldHost, player: ServerPlayer): boolean {
  if (world.countItem(player, 'explorers_ring_1', { includeNoted: true }) > 0) return true;
  if (player.equipment.ring?.itemId === 'explorers_ring_1') return true;
  if (player.bank.items.some((s) => s && s.itemId === 'explorers_ring_1' && s.qty > 0)) return true;
  if (player.activeGravestone?.items.some((s) => s.itemId === 'explorers_ring_1' && s.qty > 0)) return true;
  if (player.deathOfficeItems?.some((s) => s.itemId === 'explorers_ring_1' && s.qty > 0)) return true;
  return false;
}

function handleHansExplorersRingClaim(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): void {
  const arch = npc.archetype;
  const missingNames: string[] = [];
  for (const qid of EXPLORERS_RING_REQUIRED_QUESTS) {
    const qDef = QUESTS_BY_ID[qid];
    if (!qDef) continue;
    if ((player.quests[qid] ?? 0) < qDef.completeStage) {
      missingNames.push(qDef.name);
    }
  }

  if (missingNames.length > 0) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        "The Explorer's ring 1 is awarded to adventurers who have aided everyone across Lumbridge!",
        `Complete all 4 classic Lumbridge quests first — you still need: ${missingNames.join(', ')}.`,
      ],
    });
    return;
  }

  if (hasExplorersRingAnywhere(world, player)) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: [
        "You already own an Explorer's ring 1! Keep it safe — and if you ever lose it, return to me and I'll happily give you a replacement for free.",
      ],
    });
    return;
  }

  if (world.freeInventorySlots(player) < 1) {
    world.sendDialogue(player, {
      npcId: npc.id,
      npcName: arch.name,
      npcModelId: arch.modelId,
      lines: ["Your inventory is full! Clear at least one space and I'll hand over your Explorer's ring 1."],
    });
    return;
  }

  world.giveItem(player, 'explorers_ring_1', 1);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSfx(player, 'quest_complete', player.x, player.z);
  world.addChat(
    player,
    "Hans hands you an Explorer's ring 1 in recognition of completing all 4 classic Lumbridge quests!",
    'milestone'
  );
  world.savePlayerDirty(player, true);
  world.sendDialogue(player, {
    npcId: npc.id,
    npcName: arch.name,
    npcModelId: arch.modelId,
    lines: [
      "Thank you for everything you've done for Lumbridge! Please accept this Explorer's ring 1 — if you ever lose it, come right back to me.",
    ],
  });
}

/**
 * Handles right-clicking `Age` on Hans in Lumbridge Castle Courtyard.
 * Displays authentic account age in days since character creation (`accounts.created_at`).
 */
export function openHansAgeDialogue(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc
): void {
  const arch = npc.archetype;
  const acc =
    player.accountId > 0 ? world.db?.getAccountById?.(player.accountId) : null;
  const createdAtMs =
    typeof acc?.created_at === 'number' && Number.isFinite(acc.created_at) && acc.created_at > 0
      ? acc.created_at
      : player.lastLoginAt > 0
        ? player.lastLoginAt
        : Date.now();
  const days = Math.max(0, Math.floor((Date.now() - createdAtMs) / 86_400_000));
  const ageLine =
    days === 0
      ? 'You are a brand new adventurer in Gielinor — you arrived today!'
      : `You arrived in Gielinor ${days} day${days === 1 ? '' : 's'} ago!`;

  world.addChat(player, ageLine, 'game');
  world.sendDialogue(player, {
    npcId: npc.id,
    npcName: arch.name,
    npcModelId: arch.modelId,
    lines: [ageLine],
    options: [
      { id: 'explorers_ring', label: "Ask about the Explorer's ring 1 (Lumbridge quests)" },
      { id: 'bye', label: 'Goodbye.' },
    ],
    onOption: (optId) => {
      if (optId === 'explorers_ring') {
        handleHansExplorersRingClaim(world, player, npc);
      } else {
        world.sendDialogue(player, null);
      }
    },
  });
}
