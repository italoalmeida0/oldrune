// Authentic 2007 OSRS Prayer System (All 21 Classic F2P Prayers Levels 1-45),
// Exact DrainResistance = 60 + 2 * prayerBonus, Quick-Prayers Save/Toggle, Rapid Heal/Restore & Spec Regen.

import { MAX_SPEC_ENERGY } from '../../shared/types.js';
import { SKILL_IDS } from '../../shared/skills.js';
import {
  PRAYERS_BY_ID,
  PrayerId,
  calcPrayerDrainResistance,
  calcTotalPrayerDrainEffect,
  resolvePrayerToggle,
} from '../../shared/prayers.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type { ServerPlayer, WorldHost } from '../types.js';
import {
  getCachedEquipmentBonuses,
  getCachedPrayerMultipliers,
} from './perfCache.js';

// Per-player parity toggle for 50-tick vs 100-tick stat restore cadence
const statRestoreHalfStep = new WeakMap<ServerPlayer, boolean>();

function getPlayerPrayerBonus(player: ServerPlayer): number {
  return getCachedEquipmentBonuses(player).prayer;
}

function getDefaultQuickPrayers(player: ServerPlayer): PrayerId[] {
  const lvl = player.skills.prayer.level;
  const picks: PrayerId[] = [];
  if (lvl >= 43) picks.push('protect_from_melee');
  if (lvl >= 34) picks.push('incredible_reflexes');
  else if (lvl >= 16) picks.push('improved_reflexes');
  else if (lvl >= 7) picks.push('clarity_of_thought');

  if (lvl >= 31) picks.push('ultimate_strength');
  else if (lvl >= 13) picks.push('superhuman_strength');
  else if (lvl >= 4) picks.push('burst_of_strength');

  if (lvl >= 28) picks.push('steel_skin');
  else if (lvl >= 10) picks.push('rock_skin');
  else if (lvl >= 1) picks.push('thick_skin');

  return picks;
}

export function togglePrayer(
  world: WorldHost,
  player: ServerPlayer,
  prayerId: PrayerId
): void {
  if (player.dead) return;
  const def = PRAYERS_BY_ID[prayerId];
  if (!def) return;

  const isCurrentlyActive = player.activePrayers.includes(prayerId);
  if (!isCurrentlyActive) {
    if (player.skills.prayer.level < def.level) {
      world.addChat(
        player,
        `You need a Prayer level of ${def.level} to use ${def.name}.`
      );
      world.sendPrayers(player);
      return;
    }
    if (player.currentPrayer <= 0) {
      world.addChat(
        player,
        'You have run out of prayer points, you can recharge at an altar.'
      );
      world.sendSfx(player, 'prayer_drain');
      world.sendPrayers(player);
      return;
    }
    if (
      def.group === 'OVERHEAD' &&
      world.tick < player.protectionDisabledUntilTick
    ) {
      world.addChat(
        player,
        'You have been injured and cannot use protection prayers!'
      );
      world.sendPrayers(player);
      return;
    }
  }

  const next = resolvePrayerToggle(player.activePrayers, prayerId);
  player.activePrayers = next;
  if (next.length === 0) {
    player.prayerDrainCounter = 0;
  }

  world.sendSfx(player, isCurrentlyActive ? 'prayer_off' : 'prayer_on');
  world.sendPrayers(player);
  player.dirty = true;
}

export function toggleQuickPrayers(
  world: WorldHost,
  player: ServerPlayer
): void {
  if (player.dead) return;

  if (player.activePrayers.length > 0) {
    player.activePrayers = [];
    player.prayerDrainCounter = 0;
    world.sendSfx(player, 'prayer_off');
    world.sendPrayers(player);
    player.dirty = true;
    return;
  }

  if (player.currentPrayer <= 0) {
    world.addChat(
      player,
      'You have run out of prayer points, you can recharge at an altar.'
    );
    world.sendSfx(player, 'prayer_drain');
    return;
  }

  const desired =
    player.quickPrayers.length > 0
      ? player.quickPrayers
      : getDefaultQuickPrayers(player);

  let active: PrayerId[] = [];
  for (const id of desired) {
    const def = PRAYERS_BY_ID[id];
    if (!def) continue;
    if (player.skills.prayer.level < def.level) continue;
    if (
      def.group === 'OVERHEAD' &&
      world.tick < player.protectionDisabledUntilTick
    ) {
      continue;
    }
    active = resolvePrayerToggle(active, id);
  }

  if (active.length === 0) {
    world.addChat(player, 'You have no usable quick-prayers configured.');
    return;
  }

  player.activePrayers = active;
  world.sendSfx(player, 'prayer_on');
  world.sendPrayers(player);
  player.dirty = true;
}

export function clearAllPrayers(world: WorldHost, player: ServerPlayer): void {
  const hadActive = player.activePrayers.length > 0;
  player.activePrayers = [];
  player.prayerDrainCounter = 0;
  if (hadActive) {
    world.sendPrayers(player);
  }
}

export function disableOverheadPrayers(
  world: WorldHost,
  player: ServerPlayer,
  durationTicks: number
): void {
  player.protectionDisabledUntilTick = Math.max(
    player.protectionDisabledUntilTick,
    world.tick + durationTicks
  );
  const filtered = player.activePrayers.filter(
    (id) => PRAYERS_BY_ID[id]?.group !== 'OVERHEAD'
  );
  if (filtered.length !== player.activePrayers.length) {
    player.activePrayers = filtered;
    world.addChat(player, 'You have been injured and cannot use protection prayers!');
    world.sendSfx(player, 'prayer_drain');
    world.sendPrayers(player);
    player.dirty = true;
  }
}

/**
 * Applies authentic OSRS Protection Prayer damage reduction:
 * - 100% blocked vs NPCs (PvM)
 * - 40% reduced vs Players (PvP)
 */
export function applyProtectionPrayerDamage(
  rawDamage: number,
  style: 'melee' | 'ranged' | 'magic',
  defenderPrayers: readonly PrayerId[],
  attackerIsPlayer: boolean
): number {
  if (rawDamage <= 0) return 0;
  if (defenderPrayers.length === 0) return rawDamage;
  const mult = getCachedPrayerMultipliers(defenderPrayers);
  const protectedAgainstStyle =
    (style === 'melee' && mult.protectMelee) ||
    (style === 'ranged' && mult.protectMissiles) ||
    (style === 'magic' && mult.protectMagic);

  if (!protectedAgainstStyle) return rawDamage;
  if (!attackerIsPlayer) return 0; // 100% PvM block
  return Math.floor(rawDamage * 0.6); // 40% PvP reduction
}

export function setQuickPrayers(
  world: WorldHost,
  player: ServerPlayer,
  requested: readonly string[]
): void {
  if (!Array.isArray(requested)) return;
  let cleaned: PrayerId[] = [];
  const seen = new Set<string>();
  for (const rawId of requested) {
    if (typeof rawId !== 'string' || seen.has(rawId)) continue;
    seen.add(rawId);
    const id = rawId as PrayerId;
    if (!PRAYERS_BY_ID[id]) continue;
    cleaned = resolvePrayerToggle(cleaned, id);
  }
  player.quickPrayers = cleaned;
  world.sendJson(player, {
    t: 'state_sync',
    state: { quickPrayers: player.quickPrayers },
  });
  world.addChat(player, 'Quick-prayers saved.');
  world.savePlayerDirty(player, false);
}

export function handlePrayerMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'toggle_prayer') {
    togglePrayer(world, player, msg.prayerId);
    return true;
  }
  if (msg.t === 'toggle_quick_prayers') {
    toggleQuickPrayers(world, player);
    return true;
  }
  if (msg.t === 'set_quick_prayers') {
    setQuickPrayers(world, player, msg.prayers);
    return true;
  }
  return false;
}

/**
 * Phase 5 Tick Hook:
 * - Authentic Prayer Drain Counter (R = 60 + 2 * prayerBonus)
 * - Special Attack Energy Regen (+10% every 50 ticks / 30s)
 * - Hitpoints Regen (+1 HP every 100 ticks, or 50 ticks with Rapid Heal)
 * - Boosted / Drained Stat Drift (100 ticks normal, 50 ticks for drained stats with Rapid Restore)
 */
export function tickPrayersAndRegen(
  world: WorldHost,
  player: ServerPlayer
): void {
  if (player.dead) return;
  const now = world.tick;

  // 1. Active Prayer Drain (God Mode grants infinite prayer!)
  if (player.godMode) {
    player.prayerDrainCounter = 0;
    if (player.currentPrayer < player.skills.prayer.level) {
      player.currentPrayer = player.skills.prayer.level;
      player.skills.prayer.boostedLevel = player.currentPrayer;
    }
  } else if (player.activePrayers.length > 0) {
    const prayerBonus = getPlayerPrayerBonus(player);
    const resistance = calcPrayerDrainResistance(prayerBonus);
    const totalDrain = calcTotalPrayerDrainEffect(player.activePrayers);

    player.prayerDrainCounter += totalDrain;
    let drained = false;
    while (player.prayerDrainCounter >= resistance) {
      player.prayerDrainCounter -= resistance;
      player.currentPrayer = Math.max(0, player.currentPrayer - 1);
      drained = true;
      if (player.currentPrayer <= 0) {
        player.activePrayers = [];
        player.prayerDrainCounter = 0;
        world.addChat(
          player,
          'You have run out of prayer points, you can recharge at an altar.'
        );
        world.sendSfx(player, 'prayer_drain');
        break;
      }
    }

    if (drained) {
      player.skills.prayer.boostedLevel = player.currentPrayer;
      world.sendPrayers(player);
      player.dirty = true;
    }
  }

  const mult = getCachedPrayerMultipliers(player.activePrayers);

  // 2. Special Attack Energy Regeneration (+10% every 50 ticks, staggered by player.id to prevent 10k herd spikes)
  if (player.specialEnergy >= MAX_SPEC_ENERGY) {
    if (player.specRegenTick <= now) {
      player.specRegenTick = now + 50 + (player.id % 50);
    }
  } else {
    if (player.specRegenTick <= 0) {
      player.specRegenTick = now + 1 + (player.id % 50);
    } else if (now >= player.specRegenTick) {
      player.specialEnergy = Math.min(MAX_SPEC_ENERGY, player.specialEnergy + 10);
      player.specRegenTick = now + 50;
      player.dirty = true;
    }
  }

  // 3. Hitpoints Regeneration (100t normal, 50t with Rapid Heal)
  const hpInterval = mult.rapidHeal ? 50 : 100;
  if (player.hpRegenTick <= 0) {
    player.hpRegenTick = now + 1 + (player.id % hpInterval);
  } else {
    if (mult.rapidHeal && player.hpRegenTick - now > 50) {
      player.hpRegenTick = now + 50;
    }
    if (now >= player.hpRegenTick) {
      const maxHp = player.skills.hitpoints.level;
      if (player.currentHp > 0 && player.currentHp < maxHp) {
        player.currentHp = Math.min(maxHp, player.currentHp + 1);
        player.skills.hitpoints.boostedLevel = player.currentHp;
        world.sendSkills(player);
        player.dirty = true;
      }
      player.hpRegenTick = now + hpInterval;
    }
  }

  // 4. Stat Boost/Drain Normalization (50t half-step for Rapid Restore, 100t full step for all stats)
  if (player.statRestoreTick <= 0) {
    player.statRestoreTick = now + 1 + (player.id % 50);
    statRestoreHalfStep.set(player, false);
  } else if (now >= player.statRestoreTick) {
    const isFullCycle = statRestoreHalfStep.get(player) === true;
    statRestoreHalfStep.set(player, !isFullCycle);
    player.statRestoreTick = now + 50;

    let skillsChanged = false;
    for (const skillId of SKILL_IDS) {
      if (skillId === 'hitpoints' || skillId === 'prayer') continue;
      const st = player.skills[skillId];
      if (st.boostedLevel < st.level) {
        // Drained stat restores every 50t with Rapid Restore, or every 100t normally
        if (mult.rapidRestore || isFullCycle) {
          st.boostedLevel += 1;
          skillsChanged = true;
        }
      } else if (st.boostedLevel > st.level && isFullCycle) {
        // Boosted stat decays toward base level every 100t
        st.boostedLevel -= 1;
        skillsChanged = true;
      }
    }

    if (skillsChanged) {
      world.sendSkills(player);
      player.dirty = true;
    }
  }
}
