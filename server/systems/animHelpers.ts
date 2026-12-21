import type { ServerPlayer, WorldHost } from '../types.js';

/**
 * High-priority player animations that must NEVER be overwritten by a same-tick
 * incoming `'block'` reaction (P0 combat animation erasure fix: #555 / #558 / #565).
 *
 * When a player swings/casts/eats/drinks/teleports on tick T and an NPC also
 * strikes them on tick T, the NPC attack runs later in the same tick and used
 * to unconditionally overwrite `player.animId` with `'block'` before the delta
 * snapshot was even serialized. Guarding `'block'` against these animations
 * guarantees every weapon swing, special attack, spell cast, eat, potion drink,
 * and skilling action reaches the client intact!
 */
const BLOCK_PROTECTED_ANIMS: ReadonlySet<string> = new Set([
  'attack_slash',
  'attack_stab',
  'attack_crush',
  'attack_bow',
  'attack_magic',
  'spec_attack',
  'eat',
  'drink_potion',
  'teleport_cast',
  'pray',
  'death',
  'stun',
  'woodcut',
  'mine',
  'fish_net',
  'fish_rod',
  'cook',
  'smith',
  'firemake',
  'bury',
  'dig_spade',
  'climb_ladder',
  'spin_wheel',
  'pickpocket',
  'fletch_craft',
  'open_interact',
  'emote_wave',
  'emote_dance',
  'emote_cheer',
  'emote_bow',
  'emote_clap',
  'emote_spin',
  'emote_jump',
  'emote_think',
  'emote_angry',
  'emote_laugh',
  'emote_cry',
  'emote_salute',
]);

/**
 * Returns `true` only when it is safe to trigger a defensive `'block'` animation
 * on `player` without erasing an active higher-priority animation.
 */
export function shouldPlayBlockAnim(
  world: WorldHost,
  player: ServerPlayer
): boolean {
  if (player.dead) return false;
  if (
    world.tick < player.animUntilTick &&
    BLOCK_PROTECTED_ANIMS.has(player.animId)
  ) {
    return false;
  }
  return true;
}

/**
 * Plays `'block'` on `player` only if they are not mid-swing/mid-cast/mid-action.
 * Uses a 2-tick default so shield-block reads cleanly between attacks.
 */
export function playPlayerBlockAnim(
  world: WorldHost,
  player: ServerPlayer,
  durationTicks = 2
): void {
  if (shouldPlayBlockAnim(world, player)) {
    world.playPlayerAnim(player, 'block', durationTicks);
  }
}
