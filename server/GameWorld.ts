// Authoritative 600ms Drift-Compensated Open OldRune GameWorld Engine
// Implements WorldHost, all 8 OSRS Tick Phases, Multi-Plane Navigation, Doors/Toll Gate,
// Friends/Chat/Emotes/Commands, Zero-GC Spatial Interest Management & Binary S2C_TICK Broadcast.

import {
  AL_KHARID_SPAWN,
  ANIM_TO_INDEX,
  AOI_RADIUS,
  AnimId,
  BANK_SIZE,
  BARBARIAN_SPAWN,
  BURTHORPE_SPAWN,
  BankTabState,
  CORSAIR_DOCK,
  CRANDOR_DOCK,
  ClimbChoicePrompt,
  CollisionFlag,
  CombatStyle,
  DEFAULT_APPEARANCE,
  DRAYNOR_SPAWN,
  EDGEVILLE_SPAWN,
  EquipmentMap,
  EquipmentSlot,
  EQUIPMENT_SLOTS,
  F2P_EMOTES,
  FALADOR_SPAWN,
  FEET_COLORS,
  GE_SLOTS,
  GRAND_EXCHANGE_SPAWN,
  GeOfferState,
  GroundItemState,
  HAIR_COLORS,
  HAIR_STYLE_NAMES,
  HUD_TABS,
  HitsplatEvent,
  HitsplatKind,
  HudTabId,
  INVENTORY_SIZE,
  ItemStack,
  KARAMJA_DOCK,
  LEGS_COLORS,
  LUMBRIDGE_SPAWN,
  MAX_SECTOR_GROUND,
  MAX_SECTOR_HITSPLATS,
  MAX_SECTOR_NPCS,
  MAX_SECTOR_OVERHEADS,
  MAX_SECTOR_PLAYERS,
  MAX_SECTOR_PROJECTILES,
  MAX_XP,
  NpcPublicState,
  ObjectDeltaEvent,
  ObjectDeltaState,
  ObjectDeltaStateCode,
  OverheadChat,
  PLANE_TILE_COUNT,
  PORT_SARIM_DOCK,
  Plane,
  PlayerAppearance,
  PlayerPublicState,
  ProjectileEvent,
  RIMMINGTON_SPAWN,
  SKIN_COLORS,
  SPECTATOR_DEFAULT_SPEED,
  SPECTATOR_MAX_FLY_Y,
  SPECTATOR_MAX_SPEED,
  SPECTATOR_MIN_SPEED,
  TAVERLEY_SPAWN,
  TICK_MS,
  TORSO_COLORS,
  TUTORIAL_SPAWN,
  TileOverlay,
  TutorialStep,
  VARROCK_SPAWN,
  VISIBLE_EQUIP_SLOTS,
  WILDERNESS_DITCH_Z,
  WORLD_SIZE,
  WallEdgeDef,
  WorldObjectDef,
  XpDropEvent,
  getWildernessLevel,
} from '../shared/types.js';
import {
  SKILL_IDS,
  SKILL_TO_INDEX,
  SkillId,
  combatLevel,
  createInitialSkills,
  levelForXp,
  totalLevel,
  xpForLevel,
} from '../shared/skills.js';
import { ITEMS_BY_ID } from '../shared/items.js';
import { NPC_BY_TYPE, NPC_SPAWNS } from '../shared/npcs.js';
import { PRAYERS_BY_ID, type PrayerId, getActiveOverheadPrayerIcon } from '../shared/prayers.js';
import { QUESTS, QUESTS_BY_ID, type QuestId, getTotalQuestPoints, getTutorialHintArrow } from '../shared/quests.js';
import {
  WorldMapData,
  applyDoorState,
  buildWorldMap,
  canNpcStep as mapCanNpcStep,
  canStep as mapCanStep,
  getTileHeight,
  getZoneAt,
  hasLineOfSight as mapHasLineOfSight,
  isWalkableTile,
  setTileFire,
} from '../shared/worldMap.js';
import {
  ALTAR_PORTALS,
  AL_KHARID_PORTALS,
  ASGARNIA_SOUTH_ANCHORS,
  BARBARIAN_EDGEVILLE_ANCHORS,
  DRAYNOR_ANCHORS,
  DUNGEON_PORTALS,
  FALADOR_ANCHORS,
  LUMBRIDGE_ANCHORS,
  VARROCK_ANCHORS,
  WILDERNESS_PORTALS,
} from '../shared/regions/index.js';
import {
  BINARY_SELF_TICK_VERSION,
  BINARY_TICK_MAGIC,
  C2SMessage,
  ChatMessageEvent,
  FriendEntry,
  FullPlayerSyncPayload,
  S2CMessage,
  SectorPlayerCompact,
  SectorTickFrame,
  SelfTickFrame,
  SelfVitalsDelta,
  ServerBonusEvent,
  encodePlayerMetaBatchFromSlabs,
  encodeSectorTickBinary,
  encodeSelfTickBinary,
  encodeSinglePlayerMetaSlab,
} from '../shared/protocol.js';
import {
  computeLostStacksGravestoneFee,
  expireGravestoneToDeathOffice,
  formatGravestoneTime,
  isSafeDeathArea,
  savePlayerDeathState,
  syncPlayerGravestone,
} from './systems/death.js';
function createEmptyBank(): BankTabState {
  return {
    items: [],
    tabCount: 1,
    activeTab: 0,
    withdrawAsNote: false,
    rearrangeMode: 'swap',
    defaultQty: 1,
    customX: 10,
    maxSlots: BANK_SIZE,
  };
}

function createEmptyGeSlots(): GeOfferState[] {
  const slots: GeOfferState[] = [];
  for (let i = 0; i < GE_SLOTS; i++) {
    slots.push({
      slot: i,
      side: 'BUY',
      status: 'EMPTY',
      itemId: '',
      qtyTotal: 0,
      qtyFilled: 0,
      limitPrice: 0,
      coinsEscrowed: 0,
      collectItemId: null,
      collectItemQty: 0,
      collectCoins: 0,
    });
  }
  return slots;
}

function createEmptyQuests(): Record<QuestId, number> {
  const q = {} as Record<QuestId, number>;
  for (const quest of QUESTS) {
    q[quest.id] = 0;
  }
  return q;
}
import { isMultiCombatTile } from './systems/wilderness.js';
import { skipTutorialToLumbridge } from './systems/tutorial.js';
import { openBank } from './systems/banking.js';
import { openHansAgeDialogue } from './systems/npcAI.js';
import { finalizePlayerDeath } from './systems/combat.js';
import {
  SECTORS_PER_AXIS,
  SECTORS_PER_PLANE,
  SECTOR_SHIFT,
  SECTOR_SIZE,
  SpatialHash,
  TOTAL_SECTORS,
  TileOccupancyCounter,
  getSectorKey,
  getSectorTopic,
} from './spatial.js';
import {
  advancePlayerMovement,
  clearPlayerPath,
  computeAndAssignPlayerPath,
  computeFacing,
  findPathBFS,
  isAdjacentToFootprint,
  isAdjacentToWall,
  resetTickPathBudget,
} from './pathfinding.js';
import { BotManager, BotSpawnerHost } from './bots.js';
import type { AuthSessionToken } from './auth.js';
import {
  AccountRow,
  ActiveDialogueStep,
  ActiveTrade,
  AdminActionName,
  AdminAuditLogRow,
  DEFAULT_PLAYER_SETTINGS,
  DirtyFlag,
  GameDatabase,
  GameplaySystems,
  PendingInteraction,
  PendingProjectileImpact,
  PlayerSocket,
  ServerDoorState,
  ServerFire,
  ServerGroundItem,
  ServerNpc,
  ServerObjectState,
  ServerPlayer,
  ShopRuntimeState,
  TutorialEvent,
  WorldHost,
} from './types.js';

interface ScopedHitsplat {
  event: HitsplatEvent;
  plane: Plane;
  x: number;
  z: number;
}

interface ScopedOverhead {
  event: OverheadChat;
  plane: Plane;
  x: number;
  z: number;
}

interface PendingWorldSpawnRespawn {
  worldSpawnId: number;
  respawnAtTick: number;
}

const VALID_EMOTES = new Set<AnimId>([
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
  'emote_yes',
  'emote_shrug',
]);
// Non-combat animations that must yield immediately when the player cancels by walking away
// (prevents 6-second levitating 'teleport_cast' glide when cancelling Home Teleport or sliding mid-skilling/emote!)
const INTERRUPTIBLE_PLAYER_ANIMS = new Set<AnimId>([
  'teleport_cast',
  'home_tp_draw',
  'home_tp_read',
  'home_tp_rise',
  'woodcut',
  'mine',
  'fish_net',
  'fish_rod',
  'cook',
  'smith',
  'firemake',
  'bury',
  'pray',
  'pickpocket',
  'dig_spade',
  'spin_wheel',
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
  'emote_yes',
  'emote_shrug',
]);
const F2P_EMOTE_BY_ID = new Map(F2P_EMOTES.map((e) => [e.id, e]));
const VALID_EQUIP_SLOTS = new Set<string>(EQUIPMENT_SLOTS);
const VALID_HUD_TABS = new Set<string>(HUD_TABS);
const VALID_COMBAT_STYLES = new Set<CombatStyle>([
  'accurate',
  'aggressive',
  'defensive',
  'controlled',
  'rapid',
  'longrange',
  'autocast',
  'defensive_autocast',
]);
const MUSIC_TRACK_ID_RE = /^[a-z0-9_]{1,48}$/;
const MAX_UNLOCKED_TRACKS = 128;
const MAX_IGNORE_ENTRIES = 100;
const SKULL_DURATION_TICKS = 2_000; // 20 minutes authentic OSRS Wilderness skull
const XLOG_COMBAT_TICKS = 17; // 10.2 seconds authentic OSRS X-log protection
const SINGLE_COMBAT_PJ_TICKS = 8; // 4.8 seconds PJ timer in single-way combat

const CARDINAL_INTERACT_CATEGORIES = new Set([
  'bank_booth',
  'bank_chest',
  'furnace',
  'anvil',
  'range',
  'spinning_wheel',
  'altar',
  'stairs',
  'ladder',
  'trapdoor',
  'ge_booth',
]);

const MAX_COMMANDS_PER_TICK = 8;
const MAX_COMMAND_QUEUE_DEPTH = 8;
const MAX_INT32 = 2_147_483_647;
const MAX_SAVES_PER_TICK = 40; // Time-sliced WAL persistence (~1-3ms/tick even with 10k active accounts!)
const DIRTY_SWEEP_STRIDE = 50; // Sweep gameplay-dirtied players across 50 ticks (30s cycle)
const TICK_HISTORY_SIZE = 200;
const MAX_VISIBLE_PLAYERS = MAX_SECTOR_PLAYERS;
const MAX_VISIBLE_NPCS = MAX_SECTOR_NPCS;
const MAX_VISIBLE_GROUND = MAX_SECTOR_GROUND;
const MAX_SECTOR_PUBLIC_CHATS = 12;
const MAX_SECTOR_SFX = 4;
const PUBLIC_CHAT_COOLDOWN_TICKS = 1;

const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/g;

export type AdminActionKind = AdminActionName;

export interface AdminActionRequest {
  action: AdminActionKind;
  target?: string;
  value?: string;
  qty?: number;
  reason?: string;
}

export interface AdminActionResult {
  ok: boolean;
  message: string;
  error?: string;
}

const ADMIN_LOADOUT_KITS: Record<string, ReadonlyArray<{ itemId: string; qty: number }>> = {
  max_gear: [
    { itemId: 'abyssal_whip', qty: 1 },
    { itemId: 'dragon_scimitar', qty: 1 },
    { itemId: 'rune_full_helm', qty: 1 },
    { itemId: 'rune_platebody', qty: 1 },
    { itemId: 'rune_platelegs', qty: 1 },
    { itemId: 'rune_kiteshield', qty: 1 },
    { itemId: 'fire_cape', qty: 1 },
    { itemId: 'amulet_of_fury', qty: 1 },
    { itemId: 'rune_boots', qty: 1 },
    { itemId: 'berserker_ring', qty: 1 },
    { itemId: 'maple_shortbow', qty: 1 },
    { itemId: 'rune_arrow', qty: 5_000 },
    { itemId: 'staff_of_fire', qty: 1 },
    { itemId: 'anti_dragon_shield', qty: 1 },
  ],
  all_runes: [
    { itemId: 'air_rune', qty: 100_000 },
    { itemId: 'water_rune', qty: 100_000 },
    { itemId: 'earth_rune', qty: 100_000 },
    { itemId: 'fire_rune', qty: 100_000 },
    { itemId: 'mind_rune', qty: 100_000 },
    { itemId: 'body_rune', qty: 100_000 },
    { itemId: 'chaos_rune', qty: 100_000 },
    { itemId: 'death_rune', qty: 100_000 },
    { itemId: 'nature_rune', qty: 100_000 },
    { itemId: 'law_rune', qty: 100_000 },
    { itemId: 'cosmic_rune', qty: 100_000 },
  ],
  skiller_tools: [
    { itemId: 'rune_axe', qty: 1 },
    { itemId: 'rune_pickaxe', qty: 1 },
    { itemId: 'tinderbox', qty: 1 },
    { itemId: 'small_fishing_net', qty: 1 },
    { itemId: 'fishing_rod', qty: 1 },
    { itemId: 'fly_fishing_rod', qty: 1 },
    { itemId: 'lobster_pot', qty: 1 },
    { itemId: 'harpoon', qty: 1 },
    { itemId: 'hammer', qty: 1 },
    { itemId: 'chisel', qty: 1 },
    { itemId: 'knife', qty: 1 },
    { itemId: 'needle', qty: 1 },
    { itemId: 'thread', qty: 1_000 },
    { itemId: 'feather', qty: 5_000 },
    { itemId: 'fishing_bait', qty: 5_000 },
    { itemId: 'spade', qty: 1 },
    { itemId: 'shears', qty: 1 },
    { itemId: 'bucket', qty: 1 },
    { itemId: 'pot', qty: 1 },
  ],
  boss_food: [
    { itemId: 'shark', qty: 10 },
    { itemId: 'manta_ray', qty: 8 },
    { itemId: 'prayer_potion_4', qty: 4 },
    { itemId: 'saradomin_brew_4', qty: 2 },
    { itemId: 'super_restore_4', qty: 2 },
    { itemId: 'antifire_potion_4', qty: 1 },
    { itemId: 'strength_potion_4', qty: 1 },
  ],
  coins_10m: [{ itemId: 'coins', qty: 10_000_000 }],
};

const VALID_XP_RATES = new Set<number>([1, 2, 3, 5, 10]);
const VALID_EVENT_MULTIPLIERS = new Set<number>([1.5, 2, 3, 5, 10]);
const VALID_SLOW_CHAT_SECONDS = new Set<number>([0, 3, 5, 10]);
const EQUIPMENT_SLOT_SET = new Set<string>(EQUIPMENT_SLOTS);
// Verified walkable cell center inside Port Sarim Jail (Building #75: [223..238, 855..866])
const PORT_SARIM_JAIL: { plane: Plane; x: number; z: number } = { plane: 0, x: 230, z: 860 };

function isIntInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}

function isValidQtyOrAll(v: unknown): v is number | 'all' {
  return v === 'all' || isIntInRange(v, 1, MAX_INT32);
}

function cleanStr(v: unknown, maxLen: number): string | null {
  if (typeof v !== 'string') return null;
  const cleaned = v.replace(CONTROL_CHARS_RE, '').trim();
  if (cleaned.length > maxLen) return cleaned.slice(0, maxLen);
  return cleaned;
}

function sanitizeAppearancePayload(raw: unknown): PlayerAppearance | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const app = raw as Record<string, unknown>;
  const gender: 0 | 1 = app.gender === 1 ? 1 : 0;
  return {
    gender,
    hairStyle: isIntInRange(app.hairStyle, 0, HAIR_STYLE_NAMES.length - 1) ? app.hairStyle : 0,
    beardStyle: gender === 1 ? 0 : isIntInRange(app.beardStyle, 0, 2) ? app.beardStyle : 0,
    torsoStyle: isIntInRange(app.torsoStyle, 0, 3) ? app.torsoStyle : 0,
    legsStyle: isIntInRange(app.legsStyle, 0, 3) ? app.legsStyle : 0,
    skinColor: isIntInRange(app.skinColor, 0, SKIN_COLORS.length - 1) ? app.skinColor : 2,
    hairColor: isIntInRange(app.hairColor, 0, HAIR_COLORS.length - 1) ? app.hairColor : 0,
    torsoColor: isIntInRange(app.torsoColor, 0, TORSO_COLORS.length - 1) ? app.torsoColor : 0,
    legsColor: isIntInRange(app.legsColor, 0, LEGS_COLORS.length - 1) ? app.legsColor : 0,
    feetColor: isIntInRange(app.feetColor, 0, FEET_COLORS.length - 1) ? app.feetColor : 0,
  };
}

/**
 * Strict server-side C2S schema & bounds sanitizer.
 * Rejects NaN, Infinity, floats, negative/zero or >MAX_INT32 quantities, out-of-bounds slots/coords,
 * malformed meta_req arrays, oversized strings, and control characters BEFORE any game system sees them.
 */
export function sanitizeC2SMessage(raw: unknown): C2SMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const t = typeof m.t === 'string' ? m.t : typeof m.type === 'string' ? m.type : null;
  if (typeof t !== 'string') return null;

  switch (t) {
    case 'toggle_spectator': {
      if (m.enabled !== undefined && typeof m.enabled !== 'boolean') return null;
      const out: {
        t: 'toggle_spectator';
        enabled?: boolean;
        x?: number;
        z?: number;
        plane?: Plane;
      } = {
        t: 'toggle_spectator',
        enabled: m.enabled,
      };
      if (typeof m.x === 'number' && Number.isFinite(m.x)) {
        out.x = Math.max(1, Math.min(WORLD_SIZE - 2, m.x));
      }
      if (typeof m.z === 'number' && Number.isFinite(m.z)) {
        out.z = Math.max(1, Math.min(WORLD_SIZE - 2, m.z));
      }
      if (m.plane !== undefined) {
        if (!isIntInRange(m.plane, 0, 2)) return null;
        out.plane = m.plane as Plane;
      }
      return out;
    }

    case 'spectator_move': {
      if (
        typeof m.x !== 'number' ||
        !Number.isFinite(m.x) ||
        typeof m.z !== 'number' ||
        !Number.isFinite(m.z)
      ) {
        return null;
      }
      const plane =
        m.plane !== undefined
          ? isIntInRange(m.plane, 0, 2)
            ? (m.plane as Plane)
            : null
          : undefined;
      if (plane === null) return null;
      const flyY =
        m.flyY !== undefined
          ? typeof m.flyY === 'number' && Number.isFinite(m.flyY)
            ? m.flyY
            : null
          : undefined;
      if (flyY === null) return null;
      const facing =
        m.facing !== undefined
          ? typeof m.facing === 'number' && Number.isFinite(m.facing)
            ? m.facing
            : null
          : undefined;
      if (facing === null) return null;
      return {
        t: 'spectator_move',
        x: m.x,
        z: m.z,
        ...(plane !== undefined ? { plane } : {}),
        ...(flyY !== undefined ? { flyY } : {}),
        ...(facing !== undefined ? { facing } : {}),
      };
    }

    case 'spectator_speed':
      if (typeof m.speed !== 'number' || !Number.isFinite(m.speed)) return null;
      return { t: 'spectator_speed', speed: m.speed };

    case 'walk':
      if (!isIntInRange(m.x, 0, WORLD_SIZE - 1) || !isIntInRange(m.z, 0, WORLD_SIZE - 1)) {
        return null;
      }
      return { t: 'walk', x: m.x, z: m.z };

    case 'toggle_run':
      if (m.enabled !== undefined && typeof m.enabled !== 'boolean') return null;
      return { t: 'toggle_run', enabled: m.enabled };

    case 'interact_object': {
      const action = cleanStr(m.action, 32);
      if (!isIntInRange(m.objectId, 1, 1_000_000) || !action) return null;
      return { t: 'interact_object', objectId: m.objectId, action };
    }

    case 'interact_wall': {
      const action = cleanStr(m.action, 32);
      if (!isIntInRange(m.wallId, 1, 1_000_000) || !action) return null;
      return { t: 'interact_wall', wallId: m.wallId, action };
    }

    case 'interact_npc': {
      const action = cleanStr(m.action, 32);
      if (!isIntInRange(m.npcId, 1, MAX_INT32) || !action) return null;
      return { t: 'interact_npc', npcId: m.npcId, action };
    }

    case 'interact_ground':
      if (
        !isIntInRange(m.groundId, 1, MAX_INT32) ||
        (m.action !== 'Take' && m.action !== 'Examine')
      ) {
        return null;
      }
      return { t: 'interact_ground', groundId: m.groundId, action: m.action };

    case 'interact_player':
      if (
        !isIntInRange(m.playerId, 1, MAX_INT32) ||
        (m.action !== 'Follow' &&
          m.action !== 'Trade' &&
          m.action !== 'Attack' &&
          m.action !== 'Examine')
      ) {
        return null;
      }
      return { t: 'interact_player', playerId: m.playerId, action: m.action };

    case 'climb_choice':
      if (
        !isIntInRange(m.objectId, 1, 1_000_000) ||
        (m.direction !== 'up' && m.direction !== 'down')
      ) {
        return null;
      }
      return { t: 'climb_choice', objectId: m.objectId, direction: m.direction };

    case 'inv_use':
      if (
        !isIntInRange(m.slot, 0, INVENTORY_SIZE - 1) ||
        (m.action !== 'Eat' &&
          m.action !== 'Drink' &&
          m.action !== 'Bury' &&
          m.action !== 'Wear' &&
          m.action !== 'Wield' &&
          m.action !== 'Search' &&
          m.action !== 'Drop' &&
          m.action !== 'Examine')
      ) {
        return null;
      }
      return { t: 'inv_use', slot: m.slot, action: m.action };

    case 'inv_swap':
      if (
        !isIntInRange(m.fromSlot, 0, INVENTORY_SIZE - 1) ||
        !isIntInRange(m.toSlot, 0, INVENTORY_SIZE - 1)
      ) {
        return null;
      }
      return { t: 'inv_swap', fromSlot: m.fromSlot, toSlot: m.toSlot };

    case 'equip_remove': {
      const slot = cleanStr(m.equipSlot, 24);
      if (!slot || !VALID_EQUIP_SLOTS.has(slot)) return null;
      return { t: 'equip_remove', equipSlot: slot as EquipmentSlot };
    }

    case 'item_on_item':
      if (
        !isIntInRange(m.fromSlot, 0, INVENTORY_SIZE - 1) ||
        !isIntInRange(m.toSlot, 0, INVENTORY_SIZE - 1)
      ) {
        return null;
      }
      return { t: 'item_on_item', fromSlot: m.fromSlot, toSlot: m.toSlot };

    case 'item_on_object':
      if (
        !isIntInRange(m.slot, 0, INVENTORY_SIZE - 1) ||
        !isIntInRange(m.objectId, 1, 1_000_000)
      ) {
        return null;
      }
      return { t: 'item_on_object', slot: m.slot, objectId: m.objectId };

    case 'item_on_npc':
      if (
        !isIntInRange(m.slot, 0, INVENTORY_SIZE - 1) ||
        !isIntInRange(m.npcId, 1, MAX_INT32)
      ) {
        return null;
      }
      return { t: 'item_on_npc', slot: m.slot, npcId: m.npcId };

    case 'bank_deposit':
      if (!isIntInRange(m.invSlot, 0, INVENTORY_SIZE - 1) || !isValidQtyOrAll(m.qty)) return null;
      if (m.tab !== undefined && !isIntInRange(m.tab, 0, 8)) return null;
      return { t: 'bank_deposit', invSlot: m.invSlot, qty: m.qty, tab: m.tab };

    case 'bank_withdraw':
      if (!isIntInRange(m.bankIndex, 0, 399) || !isValidQtyOrAll(m.qty)) return null;
      if (m.asNote !== undefined && typeof m.asNote !== 'boolean') return null;
      return { t: 'bank_withdraw', bankIndex: m.bankIndex, qty: m.qty, asNote: m.asNote };

    case 'bank_move':
      if (
        !isIntInRange(m.fromIndex, 0, 399) ||
        !isIntInRange(m.toIndex, 0, 399) ||
        (m.mode !== 'swap' && m.mode !== 'insert')
      ) {
        return null;
      }
      if (m.targetTab !== undefined && !isIntInRange(m.targetTab, 0, 8)) return null;
      return {
        t: 'bank_move',
        fromIndex: m.fromIndex,
        toIndex: m.toIndex,
        mode: m.mode,
        targetTab: m.targetTab,
      };

    case 'bank_settings': {
      if (m.customX !== undefined && !isIntInRange(m.customX, 1, MAX_INT32)) return null;
      if (m.withdrawAsNote !== undefined && typeof m.withdrawAsNote !== 'boolean') return null;
      if (m.placeholders !== undefined && typeof m.placeholders !== 'boolean') return null;
      if (
        m.rearrangeMode !== undefined &&
        m.rearrangeMode !== 'swap' &&
        m.rearrangeMode !== 'insert'
      ) {
        return null;
      }
      if (
        m.defaultQty !== undefined &&
        m.defaultQty !== 1 &&
        m.defaultQty !== 5 &&
        m.defaultQty !== 10 &&
        m.defaultQty !== 'X' &&
        m.defaultQty !== 'all'
      ) {
        return null;
      }
      return {
        t: 'bank_settings',
        withdrawAsNote: m.withdrawAsNote as boolean | undefined,
        rearrangeMode: m.rearrangeMode as 'swap' | 'insert' | undefined,
        defaultQty: m.defaultQty as 1 | 5 | 10 | 'X' | 'all' | undefined,
        customX: m.customX as number | undefined,
        placeholders: m.placeholders as boolean | undefined,
      };
    }

    case 'bank_toggle_placeholders':
      if (typeof m.enabled !== 'boolean') return null;
      return { t: 'bank_toggle_placeholders', enabled: m.enabled };

    case 'unnote_banker': {
      if (!isIntInRange(m.invSlot, 0, INVENTORY_SIZE - 1)) return null;
      const npcId = m.npcId !== undefined ? (isIntInRange(m.npcId, 1, MAX_INT32) ? m.npcId : -1) : undefined;
      const objectId = m.objectId !== undefined ? (isIntInRange(m.objectId, 1, 1_000_000) ? m.objectId : -1) : undefined;
      if (npcId === -1 || objectId === -1) return null;
      return { t: 'unnote_banker', invSlot: m.invSlot, npcId, objectId };
    }

    case 'shop_buy': {
      const shopId = cleanStr(m.shopId, 48);
      const itemId = cleanStr(m.itemId, 48);
      if (!shopId || !itemId || !isIntInRange(m.qty, 1, MAX_INT32)) return null;
      return { t: 'shop_buy', shopId, itemId, qty: m.qty };
    }

    case 'shop_sell': {
      const shopId = cleanStr(m.shopId, 48);
      if (
        !shopId ||
        !isIntInRange(m.invSlot, 0, INVENTORY_SIZE - 1) ||
        !isIntInRange(m.qty, 1, MAX_INT32)
      ) {
        return null;
      }
      return { t: 'shop_sell', shopId, invSlot: m.invSlot, qty: m.qty };
    }

    case 'shop_value': {
      const shopId = cleanStr(m.shopId, 48);
      if (!shopId) return null;
      const itemId = m.itemId !== undefined ? cleanStr(m.itemId, 48) : undefined;
      const invSlot =
        m.invSlot !== undefined
          ? isIntInRange(m.invSlot, 0, INVENTORY_SIZE - 1)
            ? m.invSlot
            : -1
          : undefined;
      if (itemId === null || invSlot === -1) return null;
      if (!itemId && invSlot === undefined) return null;
      return { t: 'shop_value', shopId, itemId: itemId ?? undefined, invSlot };
    }

    case 'trade_request':
      if (!isIntInRange(m.targetPlayerId, 1, MAX_INT32)) return null;
      return { t: 'trade_request', targetPlayerId: m.targetPlayerId };

    case 'trade_accept_request':
      if (!isIntInRange(m.fromPlayerId, 1, MAX_INT32)) return null;
      return { t: 'trade_accept_request', fromPlayerId: m.fromPlayerId };

    case 'trade_offer':
      if (!isIntInRange(m.invSlot, 0, INVENTORY_SIZE - 1) || !isValidQtyOrAll(m.qty)) return null;
      return { t: 'trade_offer', invSlot: m.invSlot, qty: m.qty };

    case 'trade_remove':
      if (!isIntInRange(m.offerIndex, 0, INVENTORY_SIZE - 1) || !isValidQtyOrAll(m.qty)) {
        return null;
      }
      return { t: 'trade_remove', offerIndex: m.offerIndex, qty: m.qty };

    case 'ge_place_offer': {
      const itemId = cleanStr(m.itemId, 48);
      if (
        !itemId ||
        !isIntInRange(m.slot, 0, 5) ||
        (m.side !== 'BUY' && m.side !== 'SELL') ||
        !isIntInRange(m.qty, 1, MAX_INT32) ||
        !isIntInRange(m.limitPrice, 1, MAX_INT32)
      ) {
        return null;
      }
      // Prevent int32 overflow in qty * limitPrice escrow math!
      if (m.qty * m.limitPrice > MAX_INT32) return null;
      return {
        t: 'ge_place_offer',
        slot: m.slot,
        side: m.side,
        itemId,
        qty: m.qty,
        limitPrice: m.limitPrice,
      };
    }

    case 'ge_abort_offer':
      if (!isIntInRange(m.slot, 0, 5)) return null;
      return { t: 'ge_abort_offer', slot: m.slot };

    case 'ge_collect':
      if (!isIntInRange(m.slot, 0, 5)) return null;
      if (m.toBank !== undefined && typeof m.toBank !== 'boolean') return null;
      if (m.asNotes !== undefined && typeof m.asNotes !== 'boolean') return null;
      return { t: 'ge_collect', slot: m.slot, toBank: m.toBank, asNotes: m.asNotes };

    case 'ge_collect_all':
      if (m.toBank !== undefined && typeof m.toBank !== 'boolean') return null;
      return { t: 'ge_collect_all', toBank: m.toBank };

    case 'ge_search': {
      const query = cleanStr(m.query, 48);
      if (query === null) return null;
      return { t: 'ge_search', query };
    }

    case 'makex_confirm':
    case 'smith_anvil':
    case 'tan_hide':
    case 'craft_jewellery': {
      const recipeId = cleanStr(m.recipeId, 48);
      if (!recipeId || !isIntInRange(m.qty, 1, 1000)) return null;
      return { t, recipeId, qty: m.qty };
    }

    case 'cast_spell_npc': {
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId || !isIntInRange(m.npcId, 1, MAX_INT32)) return null;
      return { t: 'cast_spell_npc', spellId: spellId as C2SMessage extends never ? never : any, npcId: m.npcId };
    }

    case 'cast_spell_player': {
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId || !isIntInRange(m.targetPlayerId, 1, MAX_INT32)) return null;
      return { t: 'cast_spell_player', spellId: spellId as any, targetPlayerId: m.targetPlayerId };
    }

    case 'cast_spell_ground': {
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId || !isIntInRange(m.groundId, 1, MAX_INT32)) return null;
      return { t: 'cast_spell_ground', spellId: spellId as any, groundId: m.groundId };
    }

    case 'set_quick_prayers': {
      if (!Array.isArray(m.prayers) || m.prayers.length > 24) return null;
      const prayers: PrayerId[] = [];
      for (let i = 0; i < m.prayers.length; i++) {
        const pid = cleanStr(m.prayers[i], 32);
        if (pid && pid in PRAYERS_BY_ID && !prayers.includes(pid as PrayerId)) {
          prayers.push(pid as PrayerId);
        }
      }
      return { t: 'set_quick_prayers', prayers };
    }

    case 'canoe_travel': {
      const stationId = cleanStr(m.stationId, 48);
      const destId = cleanStr(m.destId, 48);
      const tier = m.tier;
      if (
        !stationId ||
        !destId ||
        (tier !== 'log' && tier !== 'dugout' && tier !== 'stable' && tier !== 'waka')
      ) {
        return null;
      }
      return { t: 'canoe_travel', stationId, tier, destId };
    }

    case 'stronghold_answer':
      if (!isIntInRange(m.doorId, 1, 1_000_000) || !isIntInRange(m.optionIndex, 0, 10)) {
        return null;
      }
      return { t: 'stronghold_answer', doorId: m.doorId, optionIndex: m.optionIndex };

    case 'dialogue_input': {
      const value = cleanStr(m.value, 64);
      if (value === null) return null;
      return { t: 'dialogue_input', value };
    }

    case 'makeover_salon': {
      const mode = m.mode;
      if (mode !== 'hair' && mode !== 'clothes' && mode !== 'makeover') return null;
      const appearance = sanitizeAppearancePayload(m.appearance);
      if (!appearance) return null;
      return { t: 'makeover_salon', mode, appearance };
    }

    case 'cast_spell_item': {
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId || !isIntInRange(m.slot, 0, INVENTORY_SIZE - 1)) return null;
      return { t: 'cast_spell_item', spellId: spellId as any, slot: m.slot };
    }

    case 'cast_teleport': {
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId) return null;
      return { t: 'cast_teleport', spellId: spellId as any };
    }

    case 'set_autocast': {
      if (m.spellId === null) return { t: 'set_autocast', spellId: null };
      const spellId = cleanStr(m.spellId, 32);
      if (!spellId) return null;
      return { t: 'set_autocast', spellId: spellId as any };
    }

    case 'chat_public': {
      const text = cleanStr(m.text, 110);
      if (!text) return null;
      return { t: 'chat_public', text };
    }

    case 'chat_pm': {
      const toUsername = cleanStr(m.toUsername, 16);
      const text = cleanStr(m.text, 120);
      if (!toUsername || !text) return null;
      return { t: 'chat_pm', toUsername, text };
    }

    case 'command': {
      const text = cleanStr(m.text, 110);
      if (!text) return null;
      return { t: 'command', text };
    }

    case 'friend_add':
    case 'friend_remove':
    case 'ignore_add':
    case 'ignore_remove': {
      const username = cleanStr(m.username, 16);
      if (!username) return null;
      return { t, username };
    }

    case 'music_unlock': {
      const trackId = cleanStr(m.trackId, 48);
      if (!trackId) return null;
      return { t: 'music_unlock', trackId };
    }

    case 'dialogue_option': {
      const optionId = cleanStr(m.optionId, 48);
      if (!optionId) return null;
      return { t: 'dialogue_option', optionId };
    }

    case 'meta_req': {
      if (!Array.isArray(m.ids) || m.ids.length === 0) return null;
      const limit = Math.min(64, m.ids.length);
      const cleanIds: number[] = [];
      for (let i = 0; i < limit; i++) {
        const id = m.ids[i];
        if (isIntInRange(id, 1, MAX_INT32)) {
          cleanIds.push(id);
        }
      }
      if (cleanIds.length === 0) return null;
      return { t: 'meta_req', ids: cleanIds };
    }

    case 'ping':
      if (typeof m.ts !== 'number' || !Number.isFinite(m.ts)) return null;
      return { t: 'ping', ts: m.ts };

    case 'logout':
    case 'tutorial_veteran_skip':
    case 'skip_tutorial':
    case 'toggle_special':
    case 'toggle_quick_prayers':
    case 'dialogue_continue':
    case 'close_modal':
    case 'bank_deposit_inventory':
    case 'bank_deposit_equipment':
    case 'trade_accept':
    case 'trade_decline':
    case 'ge_open':
    case 'items_kept_on_death_req':
    case 'death_office_open_req':
    case 'death_office_summon_gravestone':
      return { t } as C2SMessage;

    case 'gravestone_interact': {
      const action = cleanStr(m.action, 16);
      if (action !== 'loot' && action !== 'check' && action !== 'examine') return null;
      return { t: 'gravestone_interact', action };
    }

    case 'gravestone_take': {
      if (!isIntInRange(m.index, 0, 500)) return null;
      const autoEquip = typeof m.autoEquip === 'boolean' ? m.autoEquip : undefined;
      return { t: 'gravestone_take', index: m.index, autoEquip };
    }

    case 'gravestone_take_all': {
      const autoEquip = typeof m.autoEquip === 'boolean' ? m.autoEquip : undefined;
      return { t: 'gravestone_take_all', autoEquip };
    }

    case 'death_office_take': {
      if (!isIntInRange(m.index, 0, 1000)) return null;
      const autoEquip = typeof m.autoEquip === 'boolean' ? m.autoEquip : undefined;
      return { t: 'death_office_take', index: m.index, autoEquip };
    }

    case 'death_office_take_all': {
      const autoEquip = typeof m.autoEquip === 'boolean' ? m.autoEquip : undefined;
      return { t: 'death_office_take_all', autoEquip };
    }

    case 'death_coffer_deposit': {
      if (!isIntInRange(m.amountGp, 1, 2_147_483_647)) return null;
      return { t: 'death_coffer_deposit', amountGp: m.amountGp };
    }

    case 'emote': {
      const animId = cleanStr(m.animId, 32);
      const emoteId = m.emoteId !== undefined ? cleanStr(m.emoteId, 32) : undefined;
      if (!animId || emoteId === null) return null;
      return { t: 'emote', animId: animId as AnimId, emoteId: emoteId ?? undefined };
    }

    case 'makeover_accept': {
      const appearance = sanitizeAppearancePayload(m.appearance);
      if (!appearance) return null;
      return { t: 'makeover_accept', appearance };
    }

    case 'tutorial_tab_opened': {
      const tab = cleanStr(m.tab, 24);
      if (!tab || !VALID_HUD_TABS.has(tab)) return null;
      return { t: 'tutorial_tab_opened', tab: tab as HudTabId };
    }

    case 'set_combat_style': {
      const style = cleanStr(m.style, 24);
      if (!style || !VALID_COMBAT_STYLES.has(style as CombatStyle)) return null;
      return { t: 'set_combat_style', style: style as CombatStyle };
    }

    case 'toggle_auto_retaliate':
      if (typeof m.enabled !== 'boolean') return null;
      return { t: 'toggle_auto_retaliate', enabled: m.enabled };

    case 'toggle_prayer': {
      const prayerId = cleanStr(m.prayerId, 32);
      if (!prayerId || !(prayerId in PRAYERS_BY_ID)) return null;
      return { t: 'toggle_prayer', prayerId: prayerId as PrayerId };
    }

    default:
      return null;
  }
}

export function parseOsrsChatStyle(raw: string): { color: number; effect: number; text: string } {
  let text = raw.trim().slice(0, 110);
  // 4-bit color (0..11): 0=yellow, 1=red, 2=green, 3=cyan, 4=purple, 5=white,
  // 6=flash1, 7=flash2, 8=flash3, 9=glow1, 10=glow2, 11=glow3
  let color = 0;
  // 4-bit effect (0..5): 0=none, 1=wave, 2=wave2, 3=shake, 4=scroll, 5=slide
  let effect = 0;
  let hasColor = false;
  let hasEffect = false;

  for (let pass = 0; pass < 2; pass++) {
    const lower = text.toLowerCase();
    if (!hasColor && lower.startsWith('yellow:')) { color = 0; hasColor = true; text = text.slice(7); }
    else if (!hasColor && lower.startsWith('red:')) { color = 1; hasColor = true; text = text.slice(4); }
    else if (!hasColor && lower.startsWith('green:')) { color = 2; hasColor = true; text = text.slice(6); }
    else if (!hasColor && lower.startsWith('cyan:')) { color = 3; hasColor = true; text = text.slice(5); }
    else if (!hasColor && lower.startsWith('purple:')) { color = 4; hasColor = true; text = text.slice(7); }
    else if (!hasColor && lower.startsWith('white:')) { color = 5; hasColor = true; text = text.slice(6); }
    else if (!hasColor && lower.startsWith('flash1:')) { color = 6; hasColor = true; text = text.slice(7); }
    else if (!hasColor && lower.startsWith('flash2:')) { color = 7; hasColor = true; text = text.slice(7); }
    else if (!hasColor && lower.startsWith('flash3:')) { color = 8; hasColor = true; text = text.slice(7); }
    else if (!hasColor && lower.startsWith('glow1:')) { color = 9; hasColor = true; text = text.slice(6); }
    else if (!hasColor && lower.startsWith('glow2:')) { color = 10; hasColor = true; text = text.slice(6); }
    else if (!hasColor && lower.startsWith('glow3:')) { color = 11; hasColor = true; text = text.slice(6); }
    else if (!hasEffect && lower.startsWith('wave2:')) { effect = 2; hasEffect = true; text = text.slice(6); }
    else if (!hasEffect && lower.startsWith('wave:')) { effect = 1; hasEffect = true; text = text.slice(5); }
    else if (!hasEffect && lower.startsWith('shake:')) { effect = 3; hasEffect = true; text = text.slice(6); }
    else if (!hasEffect && lower.startsWith('scroll:')) { effect = 4; hasEffect = true; text = text.slice(7); }
    else if (!hasEffect && lower.startsWith('slide:')) { effect = 5; hasEffect = true; text = text.slice(6); }
    else break;
  }

  return { color, effect, text: text.trim() };
}

/**
 * Dedicated FTL-friendly direct byte writer for steady-state v4 S2C_SELF_TICK frames
 * (no XP drops, no private drops, no self hitsplats, no plane-change object deltas).
 * Writes directly into the double-buffered 2MB Uint8Array slab (ZERO DataView, ZERO allocs!).
 */
function writeFastSelfTickToSlab(
  slab: Uint8Array,
  off: number,
  tick: number,
  tickMsTenths: number,
  onlineClamped: number,
  multiCombatLut: Uint8Array,
  p: ServerPlayer
): number {
  const plane = p.plane;
  const px = p.x;
  const pz = p.z;
  const dPrevX = p.prevX - px;
  const dPrevZ = p.prevZ - pz;
  const moved = dPrevX !== 0 || dPrevZ !== 0;
  const smallPrev = dPrevX >= -127 && dPrevX <= 127 && dPrevZ >= -127 && dPrevZ <= 127;
  const ovPrayer =
    p.activePrayers.length === 0 ? 0 : getActiveOverheadPrayerIcon(p.activePrayers);

  // Header (15B): Magic (BE16), ver=4, tick (LE32), tickMsTenths (LE16), online (LE16), selfId (LE32)
  slab[off] = (BINARY_TICK_MAGIC >>> 8) & 0xff;
  slab[off + 1] = BINARY_TICK_MAGIC & 0xff;
  slab[off + 2] = BINARY_SELF_TICK_VERSION;
  slab[off + 3] = tick & 0xff;
  slab[off + 4] = (tick >>> 8) & 0xff;
  slab[off + 5] = (tick >>> 16) & 0xff;
  slab[off + 6] = (tick >>> 24) & 0xff;
  slab[off + 7] = tickMsTenths & 0xff;
  slab[off + 8] = (tickMsTenths >>> 8) & 0xff;
  slab[off + 9] = onlineClamped & 0xff;
  slab[off + 10] = (onlineClamped >>> 8) & 0xff;
  const pid = p.id;
  slab[off + 11] = pid & 0xff;
  slab[off + 12] = (pid >>> 8) & 0xff;
  slab[off + 13] = (pid >>> 16) & 0xff;
  slab[off + 14] = (pid >>> 24) & 0xff;

  // Self Vitals (14B)
  slab[off + 15] = plane & 0x3;
  const hp = p.currentHp;
  slab[off + 16] = hp & 0xff;
  slab[off + 17] = (hp >>> 8) & 0xff;
  const maxHp = p.skills.hitpoints.level;
  slab[off + 18] = maxHp & 0xff;
  slab[off + 19] = (maxHp >>> 8) & 0xff;
  const pr = p.currentPrayer;
  slab[off + 20] = pr & 0xff;
  slab[off + 21] = (pr >>> 8) & 0xff;
  const maxPr = p.skills.prayer.level;
  slab[off + 22] = maxPr & 0xff;
  slab[off + 23] = (maxPr >>> 8) & 0xff;
  const reRaw = p.runEnergy;
  const re = reRaw < 0 ? 0 : reRaw > 10000 ? 10000 : reRaw;
  slab[off + 24] = re & 0xff;
  slab[off + 25] = (re >>> 8) & 0xff;
  const seRaw = p.specialEnergy;
  slab[off + 26] = seRaw < 0 ? 0 : seRaw > 100 ? 100 : seRaw;
  const isMulti = multiCombatLut[((pz >> 2) << 8) | (px >> 2)] !== 0;
  slab[off + 27] =
    (p.runEnabled ? 1 : 0) |
    (p.specArmed ? 2 : 0) |
    (tick < p.inCombatUntilTick ? 4 : 0) |
    (tick < p.stunUntilTick ? 8 : 0) |
    (tick < p.skullUntilTick ? 16 : 0) |
    (isMulti ? 32 : 0) |
    (p.isAdmin ? 64 : 0);
  slab[off + 28] = plane === 0 && pz < WILDERNESS_DITCH_Z ? getWildernessLevel(px, pz, plane) & 0xff : 0;

  // Self Motion & Meta (10-16B)
  slab[off + 29] =
    (moved ? 1 : 0) |
    (moved && !smallPrev ? 2 : 0) |
    (p.ran ? 4 : 0) |
    (p.dead ? 8 : 0) |
    ((ovPrayer & 0x3) << 4);
  slab[off + 30] = px & 0xff;
  slab[off + 31] = (px >>> 8) & 0xff;
  slab[off + 32] = pz & 0xff;
  slab[off + 33] = (pz >>> 8) & 0xff;
  off += 34;

  if (moved) {
    if (smallPrev) {
      slab[off++] = dPrevX & 0xff;
      slab[off++] = dPrevZ & 0xff;
    } else {
      const prx = p.prevX;
      const prz = p.prevZ;
      slab[off++] = prx & 0xff;
      slab[off++] = (prx >>> 8) & 0xff;
      slab[off++] = prz & 0xff;
      slab[off++] = (prz >>> 8) & 0xff;
    }
  }
  if (p.ran) {
    const dmX = p.midX - px;
    const dmZ = p.midZ - pz;
    slab[off++] = (dmX < -127 ? -127 : dmX > 127 ? 127 : dmX) & 0xff;
    slab[off++] = (dmZ < -127 ? -127 : dmZ > 127 ? 127 : dmZ) & 0xff;
  }
  slab[off++] = p.facing & 0xff;
  const aId = p.animId;
  const animIdx =
    aId === 'idle' ? 0 : aId === 'walk' ? 1 : aId === 'run' ? 2 : (ANIM_TO_INDEX[aId] ?? 0);
  slab[off++] = (animIdx & 0x3f) | ((p.animSeq & 0x3) << 6);
  slab[off++] = p.combatLevel & 0xff;
  const mv = p.metaVersion;
  slab[off++] = mv & 0xff;
  slab[off++] = (mv >>> 8) & 0xff;
  // xpCount = 0, pgCount = 0, shCount = 0
  slab[off++] = 0;
  slab[off++] = 0;
  slab[off++] = 0;
  return off;
}

/**
 * Checks whether `(plane, x, z)` is a safe, dry, walkable tile for Spectator Mode landing.
 * Uses exact `(WORLD_SIZE + 1)` vertex stride via `getTileHeight`, exempts bridges (`bridgeTiles > 0`)
 * and underground dungeon realms (`x >= 816`), and blocks water/lava/submerged tiles.
 */
export function isDryWalkableTileOnMap(
  map: WorldMapData,
  plane: Plane,
  x: number,
  z: number
): boolean {
  if (x < 2 || x >= WORLD_SIZE - 2 || z < 2 || z >= WORLD_SIZE - 2) return false;
  if (!isWalkableTile(map, plane, x, z)) return false;
  const idx = plane * PLANE_TILE_COUNT + z * WORLD_SIZE + x;
  const flags = map.collision[idx];
  if (flags & (CollisionFlag.WATER | CollisionFlag.OBJECT_SOLID | CollisionFlag.UNWALKABLE)) {
    return false;
  }
  if (plane === 0) {
    const idx2d = z * WORLD_SIZE + x;
    if (map.bridgeTiles[idx2d] > 0 || x >= 816) {
      return true;
    }
    const ov = map.overlays[idx];
    if (
      ov === TileOverlay.WATER_RIVER ||
      ov === TileOverlay.WATER_OCEAN ||
      ov === TileOverlay.SWAMP_WATER ||
      ov === TileOverlay.LAVA
    ) {
      return false;
    }
    const wh = map.waterHeights[idx2d];
    const gh = getTileHeight(map, 0, x + 0.5, z + 0.5);
    if (wh > -90 && wh >= gh - 0.05) return false;
  }
  return true;
}

/**
 * Finds the closest dry walkable landing tile directly beneath a spectating admin:
 * - On `plane > 0`: checks exact tile + small BFS radius `5` on that floor (e.g. Castle 2F/3F).
 * - If flying outdoors over open sky (or already on `plane === 0`): drops straight down to `plane = 0`
 *   at `(startX, startZ)` and expands BFS up to `maxRadius` (default `128`), keeping surface (`x < 816`)
 *   and underground (`x >= 816`) realms strictly separated.
 * - Only falls back to `LUMBRIDGE_SPAWN` if zero dry tiles exist within `maxRadius`.
 */
export function findNearestDryWalkableOnMap(
  map: WorldMapData,
  plane: Plane,
  cx: number,
  cz: number,
  maxRadius = 128
): { plane: Plane; x: number; z: number } {
  const startX = Math.max(2, Math.min(WORLD_SIZE - 3, Math.round(cx)));
  const startZ = Math.max(2, Math.min(WORLD_SIZE - 3, Math.round(cz)));
  const isUnderground = startX >= 816;
  const minX = isUnderground ? 816 : 2;
  const maxX = isUnderground ? WORLD_SIZE - 3 : 815;
  const dirsX = [-1, 1, 0, 0, -1, 1, -1, 1];
  const dirsZ = [0, 0, -1, 1, -1, -1, 1, 1];

  const bfsPlane = (
    targetPlane: Plane,
    radius: number
  ): { plane: Plane; x: number; z: number } | null => {
    if (isDryWalkableTileOnMap(map, targetPlane, startX, startZ)) {
      return { plane: targetPlane, x: startX, z: startZ };
    }
    const span = radius * 2 + 1;
    const visited = new Uint8Array(span * span);
    const qx = new Int16Array(span * span);
    const qz = new Int16Array(span * span);
    let head = 0;
    let tail = 0;
    visited[radius * span + radius] = 1;
    qx[tail] = startX;
    qz[tail] = startZ;
    tail++;
    while (head < tail) {
      const ux = qx[head];
      const uz = qz[head];
      head++;
      for (let d = 0; d < 8; d++) {
        const nx = ux + dirsX[d];
        const nz = uz + dirsZ[d];
        if (nx < minX || nx > maxX || nz < 2 || nz >= WORLD_SIZE - 2) continue;
        const dx = nx - startX;
        const dz = nz - startZ;
        if (Math.abs(dx) > radius || Math.abs(dz) > radius) continue;
        const vi = (dz + radius) * span + (dx + radius);
        if (visited[vi]) continue;
        visited[vi] = 1;
        if (isDryWalkableTileOnMap(map, targetPlane, nx, nz)) {
          return { plane: targetPlane, x: nx, z: nz };
        }
        qx[tail] = nx;
        qz[tail] = nz;
        tail++;
      }
    }
    return null;
  };

  if (plane > 0) {
    const upper = bfsPlane(plane, 5);
    if (upper) return upper;
  }
  const ground = bfsPlane(0, maxRadius);
  if (ground) return ground;

  return { plane: LUMBRIDGE_SPAWN.plane, x: LUMBRIDGE_SPAWN.x, z: LUMBRIDGE_SPAWN.z };
}

export class GameWorld implements WorldHost, BotSpawnerHost {
  readonly map: WorldMapData;
  readonly db: GameDatabase;
  readonly systems: GameplaySystems;

  tick = 0;
  readonly players = new Map<number, ServerPlayer>();
  readonly npcs = new Map<number, ServerNpc>();
  readonly groundItems = new Map<number, ServerGroundItem>();
  readonly fires = new Map<number, ServerFire>();
  readonly doors = new Map<number, ServerDoorState>();
  readonly objectStates = new Map<number, ServerObjectState>();
  readonly trades = new Map<string, ActiveTrade>();
  readonly shops = new Map<string, ShopRuntimeState>();

  private readonly playersByAccountId = new Map<number, ServerPlayer>();
  private readonly playersByUsernameLower = new Map<string, ServerPlayer>();
  // Dense contiguous player array (O(1) swap-remove) for cache-friendly 10k-player tick loops!
  private readonly playersList: ServerPlayer[] = [];
  private readonly playerListIndex = new Map<number, number>();
  private readonly playerSpatial = new SpatialHash<ServerPlayer>();
  private readonly npcSpatial = new SpatialHash<ServerNpc>();
  private readonly groundSpatial = new SpatialHash<ServerGroundItem>();
  private readonly playerOccupancy = new TileOccupancyCounter();
  private readonly firesByTileKey = new Map<number, ServerFire>();
  private readonly worldSpawnsById = new Map<number, (typeof this.map.groundSpawns)[number]>();
  private readonly pendingWorldRespawns: PendingWorldSpawnRespawn[] = [];
  private readonly scheduledImpacts: PendingProjectileImpact[] = [];
  private readonly playersNeedingWorldDeltas = new Set<number>();
  private lastPathKeyById = new Int32Array(32768);
  private readonly visibleEquipCache = new Map<number, Partial<Record<EquipmentSlot, number>>>();
  private readonly modalAnchorByPlayer = new Map<number, { plane: Plane; x: number; z: number }>();
  private readonly lastPmTickByPlayer = new Map<number, number>();

  // 10k-scale O(1) active sets & precomputed lookups
  private readonly playersWithCommands = new Set<ServerPlayer>();
  private readonly openAutoCloseDoors = new Set<number>();
  private readonly stileWallByTileKey = new Map<number, WallEdgeDef>();
  private readonly expiringGroundItems = new Set<number>();
  private readonly privateGroundItemsByOwner = new Map<number, Set<ServerGroundItem>>();
  private readonly dirtySaveQueue = new Set<ServerPlayer>();
  private readonly unlockedTracksSetByPlayer = new Map<number, Set<string>>();
  private readonly zoneTrackNames: string[] = [];
  private readonly zoneTrackLut = new Uint8Array(256 * 256); // 4x4-tile zone music LUT (64 KB)
  private readonly multiCombatLut = new Uint8Array(256 * 256); // 4x4-tile Multi-Combat zone LUT (64 KB)
  private readonly expiredXLogIds: number[] = [];
  private readonly hotspotWalkableTiles: Int32Array;
  private publishTopicFn: ((topic: string, data: string | Uint8Array | ArrayBuffer) => void) | null =
    null;

  // Per-tick spatially-bucketed transient queues (cleared at end of Phase 8)
  private readonly tickObjectDeltas: ObjectDeltaEvent[] = [];
  private readonly tickHitsplats: ScopedHitsplat[] = [];
  private readonly tickProjectiles: ProjectileEvent[] = [];
  private readonly tickOverheads: ScopedOverhead[] = [];
  private readonly tickSectorHitsplats = new Map<number, HitsplatEvent[]>();
  private readonly tickSectorProjectiles = new Map<number, ProjectileEvent[]>();
  private readonly tickSectorOverheads = new Map<number, OverheadChat[]>();
  private readonly tickSectorChats = new Map<number, ChatMessageEvent[]>();
  private readonly tickSectorSfxCount = new Map<number, number>();
  private readonly tickMetaDirtyPlayers: ServerPlayer[] = [];
  private tickBystanderSfxCount = 0;

  // Reusable scratch buffers for zero-GC 10,000-player broadcasts
  private readonly nearbyPlayersScratch: ServerPlayer[] = [];
  private readonly nearbyNpcsScratch: ServerNpc[] = [];
  private readonly nearbyGroundScratch: ServerGroundItem[] = [];
  private readonly npcPublicCache = new Map<number, NpcPublicState>();
  private readonly npcPublicTickById = new Int32Array(4096);
  private metaSlabVersionById = new Int32Array(32768);
  private lastTrackIdxById = new Uint8Array(32768);
  private readonly metaSlabScratch: Uint8Array[] = [];
  private readonly metaDirtyBySector = new Map<number, Uint8Array[]>();
  private readonly connectedPlayersBySector: (ServerPlayer[] | undefined)[] = new Array(TOTAL_SECTORS);
  private readonly activeSectorKeys: number[] = [];
  private readonly dirtySaveScratch: ServerPlayer[] = [];
  private readonly dirtySweepIds: number[] = [];
  private dirtySweepCursor = 0;
  private sqliteFlushCount = 0;
  private sqliteSavedPlayersCount = 0;
  private readonly geSearchJsonCache = new Map<string, { tick: number; json: string }>();
  private activeGeSearchCacheKey: string | null = null;
  // Wave 16D Spigot / EssentialsX / ChatControl Server State
  private xpRate = 1;
  private maintenanceMode = false;
  private maintenanceReason = 'Server is currently under maintenance. Please try again shortly.';
  private chatMuted = false;
  private chatSlowSeconds = 0;
  private readonly lastPublicChatMsByPlayer = new Map<number, number>();
  // Wave 16E Timed Server Bonus Events (XP Boost / Drop Rate / Gold Boost)
  private readonly activeEvents: ServerBonusEvent[] = [];
  private nextEventSeq = 1;
  // Double-buffered 2MB zero-GC flat slabs for direct in-slab S2C_SELF_TICK writes!
  private readonly selfTickSlabs: [Uint8Array, Uint8Array] = [
    new Uint8Array(2 * 1024 * 1024),
    new Uint8Array(2 * 1024 * 1024),
  ];

  // Pre-allocated zero-GC scratch frames & pools for v3/v4/v5 binary encoding
  private readonly sectorPlayerPool: SectorPlayerCompact[] = Array.from(
    { length: MAX_VISIBLE_PLAYERS },
    () => ({
      id: 0,
      plane: 0 as Plane,
      x: 0,
      z: 0,
      prevX: 0,
      prevZ: 0,
      midX: 0,
      midZ: 0,
      ran: false,
      facing: 0,
      animId: 'idle' as AnimId,
      animSeq: 0,
      combatLevel: 3,
      hp: 10,
      maxHp: 10,
      inCombat: false,
      stunned: false,
      dead: false,
      overheadPrayer: 0,
      skulled: false,
      metaVersion: 1,
    })
  );
  private readonly sectorPlayersOut: SectorPlayerCompact[] = [];
  private readonly sectorNpcsOut: NpcPublicState[] = [];
  private readonly sectorGroundOut: GroundItemState[] = [];
  private readonly sectorDeltasOut: ObjectDeltaEvent[] = [];
  private readonly sectorHitsOut: HitsplatEvent[] = [];
  private readonly sectorProjOut: ProjectileEvent[] = [];
  private readonly sectorOverheadsOut: OverheadChat[] = [];
  private readonly sectorChatsOut: ChatMessageEvent[] = [];
  private readonly selfPrivateGroundOut: GroundItemState[] = [];
  private readonly selfPersonalDeltasOut: ObjectDeltaEvent[] = [];
  private readonly selfVitalsScratch: SelfVitalsDelta = {
    plane: 0,
    hp: 10,
    maxHp: 10,
    prayer: 1,
    maxPrayer: 1,
    runEnergy: 10_000,
    specEnergy: 100,
    runEnabled: false,
    specArmed: false,
    inCombat: false,
    stunned: false,
    wildernessLevel: 0,
  };
  private readonly selfTickScratch: SelfTickFrame = {
    tick: 0,
    tickDurationMs: 0,
    onlineCount: 0,
    selfId: 0,
    self: {
      plane: 0,
      hp: 10,
      maxHp: 10,
      prayer: 1,
      maxPrayer: 1,
      runEnergy: 10_000,
      specEnergy: 100,
      runEnabled: false,
      specArmed: false,
      inCombat: false,
      stunned: false,
      wildernessLevel: 0,
    },
    x: 0,
    z: 0,
    prevX: 0,
    prevZ: 0,
    midX: 0,
    midZ: 0,
    ran: false,
    facing: 0,
    animId: 'idle',
    animSeq: 0,
    combatLevel: 3,
    dead: false,
    overheadPrayer: 0,
    metaVersion: 1,
    xpDrops: [],
    privateGroundItems: [],
    selfHitsplats: [],
  };
  private readonly sectorTickScratch: SectorTickFrame = {
    tick: 0,
    sectorKey: 0,
    players: [],
    npcs: [],
    groundItems: [],
    objectDeltas: [],
    hitsplats: [],
    projectiles: [],
    overheadChats: [],
  };

  private nextPlayerId = 1;
  private nextNpcId = 1;
  private nextGroundId = 1;
  private nextFireId = 50001; // >= 50000 fire namespace for ObjectDeltaEvent
  private spectatorCount = 0;

  private readonly botManager = new BotManager();
  private readonly profileTicks = process.env.OSRS_PROFILE_TICK === '1';
  private running = false;
  private tickTimer: ReturnType<typeof setTimeout> | null = null;
  private nextTickTargetMs = 0;
  private readonly startedAtMs = Date.now();

  // Telemetry
  private readonly tickHistory: number[] = [];
  lastTickMs = 0;
  avgTickMs = 0;
  maxTickMs = 0;

  constructor(db: GameDatabase, systems: GameplaySystems) {
    this.db = db;
    this.systems = systems;
    this.map = buildWorldMap();

    this.initDoors();
    this.initNpcs();
    this.initGroundSpawns();
    this.initZoneTrackLut();
    this.hotspotWalkableTiles = this.buildHotspotWalkableTiles();
    this.systems.init(this);
  }

  private revokeAccountSessionsFn: ((accountId: number) => void) | null = null;

  setPublisher(fn: (topic: string, data: string | Uint8Array | ArrayBuffer) => void): void {
    this.publishTopicFn = fn;
  }

  setSessionRevoker(fn: (accountId: number) => void): void {
    this.revokeAccountSessionsFn = fn;
  }

  private initZoneTrackLut(): void {
    const trackToIdx = new Map<string, number>();
    this.zoneTrackNames.push(''); // 0 = none
    for (let gz = 0; gz < 256; gz++) {
      const wz = gz * 4 + 2;
      for (let gx = 0; gx < 256; gx++) {
        const wx = gx * 4 + 2;
        const zone = getZoneAt(wx, wz);
        const cell = (gz << 8) | gx;
        if (zone?.multiCombat || isMultiCombatTile(this, 0, wx, wz)) {
          this.multiCombatLut[cell] = 1;
        }
        if (!zone || !zone.musicTrack) continue;
        let idx = trackToIdx.get(zone.musicTrack);
        if (idx === undefined) {
          idx = this.zoneTrackNames.length;
          if (idx > 255) continue;
          trackToIdx.set(zone.musicTrack, idx);
          this.zoneTrackNames.push(zone.musicTrack);
        }
        this.zoneTrackLut[cell] = idx;
      }
    }
  }

  private buildHotspotWalkableTiles(): Int32Array {
    const packed: number[] = [];
    const cx = GRAND_EXCHANGE_SPAWN.x;
    const cz = GRAND_EXCHANGE_SPAWN.z;
    for (let dz = -14; dz <= 14; dz++) {
      for (let dx = -14; dx <= 14; dx++) {
        const x = cx + dx;
        const z = cz + dz;
        if (isWalkableTile(this.map, 0, x, z)) {
          packed.push((z << 10) | x);
        }
      }
    }
    if (packed.length === 0) {
      packed.push((GRAND_EXCHANGE_SPAWN.z << 10) | GRAND_EXCHANGE_SPAWN.x);
    }
    return new Int32Array(packed);
  }

  private ensurePlayerArrayCapacity(id: number): void {
    if (id < this.metaSlabVersionById.length) return;
    let nextLen = this.metaSlabVersionById.length;
    while (nextLen <= id) nextLen <<= 1;
    const nextMeta = new Int32Array(nextLen);
    nextMeta.set(this.metaSlabVersionById);
    this.metaSlabVersionById = nextMeta;
    const nextTrack = new Uint8Array(nextLen);
    nextTrack.set(this.lastTrackIdxById);
    this.lastTrackIdxById = nextTrack;
    const nextPath = new Int32Array(nextLen);
    nextPath.set(this.lastPathKeyById);
    this.lastPathKeyById = nextPath;
  }

  private clearLastPathKey(playerId: number): void {
    if (playerId < this.lastPathKeyById.length) {
      this.lastPathKeyById[playerId] = 0;
    }
  }

  private updatePlayerSector(player: ServerPlayer): void {
    const nextKey = getSectorKey(player.plane, player.x, player.z);
    if (player.sectorKey === nextKey) return;
    const nextTopic = getSectorTopic(nextKey);
    if (player.ws && player.ws.readyState === 1) {
      try {
        if (player.sectorTopic && player.ws.unsubscribe) {
          player.ws.unsubscribe(player.sectorTopic);
        }
        if (player.ws.subscribe) {
          player.ws.subscribe(nextTopic);
        }
      } catch {
        // ignore closed socket
      }
    }
    player.sectorKey = nextKey;
    player.sectorTopic = nextTopic;
  }

  private markDirty(player: ServerPlayer, mask: number): void {
    if (player.ephemeral || player.isBot || player.accountId <= 0) return;
    player.dirty = true;
    player.dirtyMask |= mask;
    this.dirtySaveQueue.add(player);
  }

  private initDoors(): void {
    for (const wall of this.map.walls) {
      if (wall.kind === 'stile') {
        this.stileWallByTileKey.set((wall.plane << 20) | (wall.z << 10) | wall.x, wall);
      }
      if (!wall.interactive) continue;
      const defaultOpen = Boolean(wall.openByDefault);
      this.doors.set(wall.id, {
        wallId: wall.id,
        open: defaultOpen,
        defaultOpen,
        autoCloseAtTick: 0,
      });
    }
  }

  private initNpcs(): void {
    for (const sp of NPC_SPAWNS) {
      this.spawnNpc(sp.typeId, sp.plane, sp.x, sp.z, { facing: sp.facing });
    }
  }

  private initGroundSpawns(): void {
    for (const gs of this.map.groundSpawns) {
      this.worldSpawnsById.set(gs.id, gs);
      this.addGroundItem(gs.itemId, gs.qty, gs.plane, gs.x, gs.z, {
        ownerPlayerId: null,
        publicTicks: 0,
        despawnTicks: Number.MAX_SAFE_INTEGER,
        worldSpawnId: gs.id,
      });
    }
  }

  // ============================================================================
  // DRIFT-COMPENSATED 600ms TICK LOOP
  // ============================================================================

  start(): void {
    if (this.running) return;
    this.running = true;
    this.nextTickTargetMs = performance.now() + TICK_MS;
    this.scheduleNextTick();
  }

  stop(): void {
    this.running = false;
    if (this.tickTimer !== null) {
      clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
    // Finalize any players mid-death collapse before flushing to SQLite so zero gravestones or PvP drops are lost!
    for (let i = 0; i < this.playersList.length; i++) {
      const p = this.playersList[i];
      if (p.dead) {
        this.respawnPlayer(p);
      }
    }
    this.flushDirtyPlayers();
  }

  private scheduleNextTick(): void {
    if (!this.running) return;
    const delay = Math.max(1, Math.round(this.nextTickTargetMs - performance.now()));
    this.tickTimer = setTimeout(() => {
      if (!this.running) return;
      this.stepTick();
      const now = performance.now();
      this.nextTickTargetMs += TICK_MS;
      // Avoid spiral of death if process was suspended
      if (this.nextTickTargetMs < now - TICK_MS * 2) {
        this.nextTickTargetMs = now + TICK_MS;
      }
      this.scheduleNextTick();
    }, delay);
  }

  /**
   * Executes one complete deterministic 600ms OSRS game tick (Phases 1..8).
   */
  stepTick(): void {
    const t0 = performance.now();
    const prof = this.profileTicks;
    this.tick++;
    resetTickPathBudget();

    // Phase 1: Input Drain & Action Queueing (O(active senders) — zero full 10k scan, zero .shift()!)
    const p1Counts = prof ? new Map<string, { n: number; ms: number }>() : null;
    if (this.playersWithCommands.size > 0) {
      for (const player of this.playersWithCommands) {
        const q = player.commandQueue;
        let head = player.commandHead;
        const avail = q.length - head;
        if (avail <= 0) {
          q.length = 0;
          player.commandHead = 0;
          this.playersWithCommands.delete(player);
          continue;
        }
        const limit = avail < MAX_COMMANDS_PER_TICK ? avail : MAX_COMMANDS_PER_TICK;
        for (let i = 0; i < limit; i++) {
          const msg = q[head++];
          if (p1Counts) {
            const c0 = performance.now();
            this.processPlayerCommand(player, msg);
            const dt = performance.now() - c0;
            let e = p1Counts.get(msg.t);
            if (!e) {
              e = { n: 0, ms: 0 };
              p1Counts.set(msg.t, e);
            }
            e.n++;
            e.ms += dt;
          } else {
            this.processPlayerCommand(player, msg);
          }
          // Stop processing remaining queued commands if this command logged out / disconnected the player!
          if (!this.players.has(player.id)) {
            head = q.length;
            break;
          }
        }
        if (head >= q.length) {
          q.length = 0;
          player.commandHead = 0;
          this.playersWithCommands.delete(player);
        } else {
          player.commandHead = head;
        }
      }
    }

    const t1 = prof ? performance.now() : 0;
    if (p1Counts && p1Counts.size > 0 && this.players.size >= 5000) {
      const top = [...p1Counts.entries()]
        .sort((a, b) => b[1].ms - a[1].ms)
        .slice(0, 6)
        .map(([k, v]) => `${k}:${v.n}=${v.ms.toFixed(1)}ms`)
        .join(' ');
      console.log(`  [P1 tick=${this.tick}] ${top}`);
    }

    // Phase 2: Player Movement, Follow, Pending Teleports & Interaction Arrival (dense array loop!)
    const pList = this.playersList;
    const hasAnyModalAnchors = this.modalAnchorByPlayer.size > 0;
    for (let pi = 0; pi < pList.length; pi++) {
      const player = pList[pi];
      if (player.spectator) continue;
      // Pending magic / ladder / quest teleports
      if (player.pendingTeleport && this.tick >= player.pendingTeleport.arriveTick) {
        const tp = player.pendingTeleport;
        player.pendingTeleport = null;
        if (!player.dead) {
          this.teleportPlayer(player, tp.plane, tp.x, tp.z);
          // Preserve magic.ts's 5t teleport_cast (3t cast + 2t smooth arrival settle) and broadcast arrival SFX!
          this.broadcastSfx(player.plane, player.x, player.z, 'teleport', 14);
          if (tp.message) this.addChat(player, tp.message, 'game');
        }
        continue;
      }

      // Follow another player smoothly
      if (player.followPlayerId !== null && !player.dead) {
        const target = this.players.get(player.followPlayerId);
        if (!target || target.spectator || target.plane !== player.plane || target.dead) {
          player.followPlayerId = null;
        } else {
          const dist = Math.max(Math.abs(target.x - player.x), Math.abs(target.z - player.z));
          if (dist > 1) {
            this.queuePathTo(player, target.prevX, target.prevZ);
          } else {
            this.faceTile(player, target.x, target.z);
          }
        }
      }

      // Re-path toward moving NPC if chasing to interact
      if (
        player.pendingInteraction &&
        (player.pendingInteraction.kind === 'npc' ||
          player.pendingInteraction.kind === 'item_on_npc') &&
        player.path.length === 0
      ) {
        const npc = this.npcs.get(player.pendingInteraction.npcId);
        if (npc && !npc.dead && npc.plane === player.plane) {
          if (!this.isPlayerNearNpc(player, npc)) {
            this.queuePathTo(player, npc.x, npc.z, {
              adjacent: true,
              targetWidth: npc.archetype.size,
              targetDepth: npc.archetype.size,
            });
          }
        }
      }

      const prevPlane = player.plane;
      const prevX = player.x;
      const prevZ = player.z;
      const step = advancePlayerMovement(this.map, player, this.tick);
      if (step.moved) {
        this.playerSpatial.update(player);
        if (!player.dead) {
          this.playerOccupancy.move(prevPlane, prevX, prevZ, player.plane, player.x, player.z);
        }
        this.updatePlayerSector(player);
        this.markDirty(player, DirtyFlag.STATE);
        // Auto-close any open Bank/Shop/GE/Smithing/Make-X/Dialogue modal if player walked > 4 tiles away
        if (hasAnyModalAnchors) {
          const modalAnchor = this.modalAnchorByPlayer.get(player.id);
          if (
            modalAnchor &&
            (modalAnchor.plane !== player.plane ||
              Math.max(Math.abs(player.x - modalAnchor.x), Math.abs(player.z - modalAnchor.z)) > 4)
          ) {
            this.dismissOpenModals(player);
          }
        }
        // Unlock zone music automatically in O(1) via 64 KB 4x4-tile LUT + per-player last-track fast path
        if (!player.isBot && !player.spectator) {
          const trackIdx = this.zoneTrackLut[((player.z >> 2) << 8) | (player.x >> 2)];
          if (trackIdx > 0 && this.lastTrackIdxById[player.id] !== trackIdx) {
            this.lastTrackIdxById[player.id] = trackIdx;
            const trackName = this.zoneTrackNames[trackIdx];
            const set = this.unlockedTracksSetByPlayer.get(player.id);
            if (set && !set.has(trackName)) {
              set.add(trackName);
              player.unlockedTracks.push(trackName);
            }
          }
        }
        // Reset idle/interruptible animation when walking/running so cancelled Home Teleport / skilling / emotes never glide!
        if (
          this.tick >= player.animUntilTick ||
          (!player.pendingTeleport && INTERRUPTIBLE_PLAYER_ANIMS.has(player.animId))
        ) {
          player.animUntilTick = 0;
          player.animId = step.ran ? 'run' : 'walk';
        }
        // Notify tutorial zone triggers
        if (player.tutorialStep < 25) {
          this.notifyTutorialEvent(player, { kind: 'entered_zone', x: player.x, z: player.z });
        }
      } else if (this.tick >= player.animUntilTick && (player.animId === 'walk' || player.animId === 'run')) {
        player.animId = 'idle';
      }

      if (step.ranOutOfEnergy) {
        this.addChat(player, 'You have run out of run energy.', 'game');
      }

      // Check arrival for pending interaction
      if (player.pendingInteraction && !player.dead) {
        this.checkPendingInteractionArrival(player);
      }
    }

    const t2 = prof ? performance.now() : 0;

    // Phase 3: Player Combat, Spells, Delayed Projectile Impacts & Skilling (dense array loop!)
    for (let pi = 0; pi < pList.length; pi++) {
      const player = pList[pi];
      if (player.attackDelay > 0) player.attackDelay--;
      if (player.eatDelay > 0) player.eatDelay--;
      if (player.potionDelay > 0) player.potionDelay--;
      if (player.actionDelay > 0) player.actionDelay--;

      // Handle dead player respawn
      if (player.dead) {
        if (this.tick >= player.deathTick) {
          this.respawnPlayer(player);
        }
        continue;
      }

      if (player.isBot) continue;
      this.systems.tickPlayerCombatAndSkilling(this, player);
    }

    this.processScheduledImpacts();

    const t3 = prof ? performance.now() : 0;

    // Phase 4: NPC AI, Movement, Combat & Ambient Bots
    this.systems.tickNpcs(this);
    this.botManager.tick(this);

    const t4 = prof ? performance.now() : 0;

    // Phase 5: Prayers, Stat Regen, Special Energy Regen & X-Log Expiry (dense array loop!)
    const curTick = this.tick;
    this.expiredXLogIds.length = 0;
    for (let pi = 0; pi < pList.length; pi++) {
      const player = pList[pi];
      // Wait for dying X-logged players to finish respawnPlayer() before disconnecting so they NEVER save at 0 HP in Wilderness!
      if (player.xLogUntilTick > 0 && !player.dead && curTick >= player.xLogUntilTick) {
        this.expiredXLogIds.push(player.id);
        continue;
      }
      if (player.dead) continue;
      if (player.godMode) {
        player.currentHp = player.skills.hitpoints.level;
        player.skills.hitpoints.boostedLevel = player.currentHp;
        player.currentPrayer = player.skills.prayer.level;
        player.skills.prayer.boostedLevel = player.currentPrayer;
        player.runEnergy = 10_000;
        player.specialEnergy = 100;
      }
      if (
        !player.isBot &&
        (player.activePrayers.length > 0 ||
          player.specRegenTick <= curTick ||
          player.hpRegenTick <= curTick ||
          player.statRestoreTick <= curTick)
      ) {
        this.systems.tickPrayersAndRegen(this, player);
      }
      // Clear expired one-shot animation back to idle
      if (
        curTick >= player.animUntilTick &&
        player.animId !== 'idle' &&
        player.animId !== 'walk' &&
        player.animId !== 'run'
      ) {
        player.animId = 'idle';
      }
    }
    if (this.expiredXLogIds.length > 0) {
      for (let i = 0; i < this.expiredXLogIds.length; i++) {
        this.disconnectPlayer(this.expiredXLogIds[i]);
      }
      this.expiredXLogIds.length = 0;
    }

    const t5 = prof ? performance.now() : 0;

    // Phase 6: World Timers (Ground Items, Fires, Depleted Resources, Doors, World Spawns)
    this.tickWorldTimers();

    // Phase 7: Trade, Shops & Grand Exchange Settlement
    this.systems.tickWorldSystems(this);

    const t7 = prof ? performance.now() : 0;

    // Phase 8: Spatial Interest Management, Binary Sector/Self Broadcast & Time-Sliced SQLite Flush
    const elapsedBeforeNet = performance.now() - t0;
    this.broadcastTickFrames(elapsedBeforeNet);

    const t8 = prof ? performance.now() : 0;

    // Time-sliced non-blocking SQLite WAL persistence (max 40 players/tick -> ~2ms/tick!)
    this.flushDirtyPlayersSlice(MAX_SAVES_PER_TICK);

    // Expire finished timed bonus events cleanly & notify clients
    if (this.activeEvents.length > 0) {
      this.checkExpiredBonusEvents();
    }

    if (prof && this.players.size >= 5000) {
      const t9 = performance.now();
      console.log(
        `[PROF tick=${this.tick} n=${this.players.size} sec=${this.activeSectorKeys.length} metaDirty=${this.tickMetaDirtyPlayers.length}] ` +
          `total=${(t9 - t0).toFixed(2)}ms | p1=${(t1 - t0).toFixed(2)} p2=${(t2 - t1).toFixed(2)} p3=${(t3 - t2).toFixed(2)} ` +
          `p4=${(t4 - t3).toFixed(2)} p5=${(t5 - t4).toFixed(2)} p67=${(t7 - t5).toFixed(2)} p8=${(t8 - t7).toFixed(2)} sql=${(t9 - t8).toFixed(2)}`
      );
    }

    // Clear per-tick transient queues
    this.tickObjectDeltas.length = 0;
    this.tickHitsplats.length = 0;
    this.tickProjectiles.length = 0;
    this.tickOverheads.length = 0;
    if (this.tickSectorHitsplats.size > 0) this.tickSectorHitsplats.clear();
    if (this.tickSectorProjectiles.size > 0) this.tickSectorProjectiles.clear();
    if (this.tickSectorOverheads.size > 0) this.tickSectorOverheads.clear();
    if (this.tickSectorChats.size > 0) this.tickSectorChats.clear();
    if (this.tickSectorSfxCount.size > 0) this.tickSectorSfxCount.clear();
    this.tickMetaDirtyPlayers.length = 0;
    this.tickBystanderSfxCount = 0;

    // Record tick duration telemetry
    const totalMs = performance.now() - t0;
    this.lastTickMs = Math.round(totalMs * 100) / 100;
    if (totalMs > this.maxTickMs) this.maxTickMs = Math.round(totalMs * 100) / 100;
    this.tickHistory.push(totalMs);
    if (this.tickHistory.length > TICK_HISTORY_SIZE) this.tickHistory.shift();
    let sum = 0;
    for (let i = 0; i < this.tickHistory.length; i++) sum += this.tickHistory[i];
    this.avgTickMs = Math.round((sum / this.tickHistory.length) * 100) / 100;
  }

  // ============================================================================
  // PLAYER SESSION LIFECYCLE (REAL ACCOUNTS, EPHEMERAL LOADTEST, BOTS)
  // ============================================================================

  isAccountOnline(accountId: number): boolean {
    return this.playersByAccountId.has(accountId);
  }

  joinPlayerFromSession(session: AuthSessionToken, ws: PlayerSocket): ServerPlayer | null {
    // STRICT ATOMIC SINGLE-SESSION ENFORCEMENT:
    // If this real account already has an active session, save & kick the old session cleanly
    // BEFORE loading from SQLite — guarantees ZERO dual-login item/trade/bank dupe window!
    if (!session.ephemeral && this.playersByAccountId.has(session.accountId)) {
      const existing = this.playersByAccountId.get(session.accountId)!;
      const oldWs = existing.ws;
      if (oldWs && oldWs.readyState === 1) {
        this.sendRawJson(oldWs, {
          t: 'auth_error',
          message: 'Your account was logged in from another location.',
        });
      }
      this.disconnectPlayer(existing.id);
      if (oldWs) {
        try {
          oldWs.close(4003, 'Logged in from another location');
        } catch {
          // ignore
        }
      }
    }

    const playerId = this.nextPlayerId++;
    let player: ServerPlayer;

    if (session.ephemeral) {
      // Ephemeral loadtest player — spread continent-wide OR packed into Grand Exchange hotspot!
      const skills = createInitialSkills();
      let sx: number;
      let sz: number;
      if (session.spawnMode === 'hotspot') {
        const packed = this.hotspotWalkableTiles[playerId % this.hotspotWalkableTiles.length];
        sx = packed & 0x3ff;
        sz = (packed >>> 10) & 0x3ff;
      } else {
        const spawnHubs = [
          LUMBRIDGE_SPAWN,
          VARROCK_SPAWN,
          GRAND_EXCHANGE_SPAWN,
          FALADOR_SPAWN,
          EDGEVILLE_SPAWN,
          DRAYNOR_SPAWN,
          AL_KHARID_SPAWN,
          BARBARIAN_SPAWN,
          PORT_SARIM_DOCK,
          KARAMJA_DOCK,
          CORSAIR_DOCK,
          BURTHORPE_SPAWN,
          TAVERLEY_SPAWN,
          RIMMINGTON_SPAWN,
        ];
        const hub = spawnHubs[playerId % spawnHubs.length];
        sx = hub.x + ((playerId * 7) % 9) - 4;
        sz = hub.z + ((playerId * 13) % 9) - 4;
        if (!isWalkableTile(this.map, 0, sx, sz)) {
          sx = hub.x;
          sz = hub.z;
        }
      }

      player = {
        id: playerId,
        accountId: session.accountId,
        username: session.username,
        displayName: session.username,
        rights: 0,
        isAdmin: false,
        mutedUntil: 0,
        godMode: false,
        isBot: false,
        ephemeral: true,
        ws,
        connectedAt: Date.now(),
        lastLoginAt: Date.now(),
        dirty: false,
        dirtyMask: 0,
        plane: 0,
        x: sx,
        z: sz,
        prevX: sx,
        prevZ: sz,
        midX: sx,
        midZ: sz,
        ran: false,
        facing: 0,
        path: [],
        pathHead: 0,
        pathRef: null,
        animId: 'idle',
        animSeq: 0,
        animUntilTick: 0,
        followPlayerId: null,
        appearance: { ...DEFAULT_APPEARANCE },
        makeoverDone: true,
        tutorialStep: 25,
        tutorialFlags: {},
        settings: { ...DEFAULT_PLAYER_SETTINGS },
        metaVersion: 1,
        metaSlab: null,
        sectorKey: -1,
        sectorTopic: null,
        personalTopic: `p:${playerId}`,
        lastPublicChatTick: -10,
        skills,
        combatLevel: combatLevel(skills),
        totalLevel: totalLevel(skills),
        currentHp: 10,
        currentPrayer: 1,
        prayerDrainCounter: 0,
        runEnergy: 10_000,
        runEnabled: true,
        specialEnergy: 100,
        specArmed: false,
        specRegenTick: this.tick + 50,
        hpRegenTick: this.tick + 100,
        statRestoreTick: this.tick + 100,
        inventory:
          session.spawnMode === 'full_gameplay'
            ? [
                { itemId: 'bronze_scimitar', qty: 1 },
                { itemId: 'wooden_shield', qty: 1 },
                { itemId: 'lobster', qty: 5 },
                { itemId: 'coins', qty: 500 },
                ...new Array(INVENTORY_SIZE - 4).fill(null),
              ]
            : new Array(INVENTORY_SIZE).fill(null),
        equipment: {},
        weightKg: 0,
        bank: createEmptyBank(),
        bankOpen: false,
        openShopId: null,
        geOpen: false,
        geOffers: createEmptyGeSlots(),
        combatStyle: 'accurate',
        autoRetaliate: true,
        autocastSpell: null,
        manualCastSpell: null,
        activePrayers: [],
        quickPrayers: [],
        protectionDisabledUntilTick: 0,
        combatTargetKind: null,
        combatTargetId: null,
        lastAttackerNpcId: null,
        lastAttackerPlayerId: null,
        lastAttackedAtTick: 0,
        inCombatUntilTick: 0,
        skullUntilTick: 0,
        teleblockedUntilTick: 0,
        pvpDamageContributors: new Map(),
        xLogUntilTick: 0,
        attackDelay: 0,
        eatDelay: 0,
        potionDelay: 0,
        actionDelay: 0,
        stunUntilTick: 0,
        bindUntilTick: 0,
        dead: false,
        deathTick: 0,
        homeTpReadyAt: 0,
        pendingTeleport: null,
        pendingInteraction: null,
        activeSkilling: null,
        pendingMakeX: null,
        activeDialogue: null,
        activeClimbPrompt: null,
        quests: createEmptyQuests(),
        questPoints: 0,
        clueStepId: null,
        clueStepsDone: 0,
        activeTradeId: null,
        incomingTradeRequests: new Map(),
        friends: [],
        ignores: [],
        unlockedTracks: ['scape_main', 'newbie_melody', 'harmony'],
        hopperHasWheat: false,
        flourBinCount: 0,
        threadUses: 0,
        draynorLapStage: 0,
        lumbridgeLapStage: 0,
        commandQueue: [],
        commandHead: 0,
        pendingXpDrops: [],
        pendingSelfHitsplats: [],
      };
      if (session.spawnMode === 'full_gameplay') {
        this.recalcWeight(player);
      }
    } else {
      const rec = this.db.loadPlayer(session.accountId);
      if (!rec) {
        this.sendRawJson(ws, { t: 'auth_error', message: 'Account data could not be loaded.' });
        return null;
      }
      if (rec.account.banned) {
        const until = rec.account.banned_until ?? 0;
        const now = Date.now();
        if (until > 0 && now >= until) {
          this.db.setAccountBan(rec.account.id, false, null);
          rec.account.banned = 0;
          rec.account.ban_reason = null;
          rec.account.banned_until = 0;
        } else {
          const reasonSuffix = rec.account.ban_reason ? ` Reason: ${rec.account.ban_reason}` : '';
          const remSuffix =
            until > 0 ? ` (${Math.max(1, Math.ceil((until - now) / 60_000))}m remaining)` : '';
          this.sendRawJson(ws, {
            t: 'auth_error',
            message: `This account has been banned${remSuffix}.${reasonSuffix}`,
          });
          return null;
        }
      }
      if (this.maintenanceMode && rec.account.is_admin !== 1) {
        this.sendRawJson(ws, {
          t: 'auth_error',
          message: this.maintenanceReason,
        });
        return null;
      }

      // Ensure saved tile is walkable (defensive fallback)
      let px = rec.x;
      let pz = rec.z;
      let pplane = rec.plane;
      let tutStep = rec.tutorialStep;
      let makeoverDone = rec.makeoverDone;
      // Under OSRS_LOADTEST=1 full_gameplay mode, graduate fresh loadtest persisted accounts across F2P hubs
      if (
        process.env.OSRS_LOADTEST === '1' &&
        session.spawnMode === 'full_gameplay' &&
        tutStep < 25
      ) {
        const hubs = [
          LUMBRIDGE_SPAWN,
          VARROCK_SPAWN,
          GRAND_EXCHANGE_SPAWN,
          FALADOR_SPAWN,
          EDGEVILLE_SPAWN,
          DRAYNOR_SPAWN,
          AL_KHARID_SPAWN,
          BARBARIAN_SPAWN,
          PORT_SARIM_DOCK,
          KARAMJA_DOCK,
          CORSAIR_DOCK,
          BURTHORPE_SPAWN,
        ];
        const hub = hubs[playerId % hubs.length];
        px = hub.x + ((playerId * 7) % 9) - 4;
        pz = hub.z + ((playerId * 13) % 9) - 4;
        pplane = 0;
        tutStep = 25;
        makeoverDone = true;
        rec.inventory[0] = { itemId: 'bronze_scimitar', qty: 1 };
        rec.inventory[1] = { itemId: 'wooden_shield', qty: 1 };
        rec.inventory[2] = { itemId: 'lobster', qty: 5 };
        rec.inventory[3] = { itemId: 'coins', qty: 500 };
      }
      if (!isWalkableTile(this.map, pplane, px, pz)) {
        const fb = tutStep < 25 ? TUTORIAL_SPAWN : LUMBRIDGE_SPAWN;
        px = fb.x;
        pz = fb.z;
        pplane = fb.plane;
      }

      player = {
        id: playerId,
        accountId: rec.account.id,
        username: rec.account.username,
        displayName: rec.account.display_name,
        rights: rec.account.rights,
        isAdmin: Boolean(rec.account.is_admin),
        mutedUntil: rec.account.muted_until ?? 0,
        godMode: false,
        isBot: false,
        ephemeral: false,
        ws,
        connectedAt: Date.now(),
        lastLoginAt: rec.account.last_login_at,
        dirty: false,
        dirtyMask: 0,
        plane: pplane,
        x: px,
        z: pz,
        prevX: px,
        prevZ: pz,
        midX: px,
        midZ: pz,
        ran: false,
        facing: 0,
        path: [],
        pathHead: 0,
        pathRef: null,
        animId: 'idle',
        animSeq: 0,
        animUntilTick: 0,
        followPlayerId: null,
        appearance: rec.appearance,
        makeoverDone,
        tutorialStep: tutStep,
        tutorialFlags: rec.tutorialFlags,
        settings: rec.settings,
        metaVersion: 1,
        metaSlab: null,
        sectorKey: -1,
        sectorTopic: null,
        personalTopic: `p:${playerId}`,
        lastPublicChatTick: -10,
        skills: rec.skills,
        combatLevel: combatLevel(rec.skills),
        totalLevel: totalLevel(rec.skills),
        currentHp: Math.min(rec.skills.hitpoints.level, Math.max(1, rec.currentHp)),
        currentPrayer: Math.min(rec.skills.prayer.level, Math.max(0, rec.currentPrayer)),
        prayerDrainCounter: 0,
        runEnergy: rec.runEnergy,
        runEnabled: rec.runEnabled,
        specialEnergy: rec.specialEnergy,
        specArmed: false,
        specRegenTick: this.tick + 50,
        hpRegenTick: this.tick + 100,
        statRestoreTick: this.tick + 100,
        inventory: rec.inventory,
        equipment: rec.equipment,
        weightKg: 0,
        bank: rec.bank,
        bankOpen: false,
        openShopId: null,
        geOpen: false,
        geOffers: rec.geOffers,
        combatStyle: rec.combatStyle,
        autoRetaliate: rec.autoRetaliate,
        autocastSpell: rec.autocastSpell,
        manualCastSpell: null,
        activePrayers: [],
        quickPrayers: rec.quickPrayers,
        protectionDisabledUntilTick: 0,
        combatTargetKind: null,
        combatTargetId: null,
        lastAttackerNpcId: null,
        lastAttackerPlayerId: null,
        lastAttackedAtTick: 0,
        inCombatUntilTick: 0,
        skullUntilTick: rec.skullTicksLeft > 0 ? this.tick + rec.skullTicksLeft : 0,
        teleblockedUntilTick: 0,
        pvpDamageContributors: new Map(),
        xLogUntilTick: 0,
        attackDelay: 0,
        eatDelay: 0,
        potionDelay: 0,
        actionDelay: 0,
        stunUntilTick: 0,
        bindUntilTick: 0,
        dead: false,
        deathTick: 0,
        homeTpReadyAt: rec.homeTpReadyAt,
        pendingTeleport: null,
        pendingInteraction: null,
        activeSkilling: null,
        pendingMakeX: null,
        activeDialogue: null,
        activeClimbPrompt: null,
        quests: rec.quests,
        questPoints: getTotalQuestPoints(rec.quests),
        clueStepId: rec.clueStepId,
        clueStepsDone: rec.clueStepsDone,
        activeTradeId: null,
        incomingTradeRequests: new Map(),
        friends: rec.friends,
        ignores: rec.ignores,
        unlockedTracks: rec.unlockedTracks,
        hopperHasWheat: false,
        flourBinCount: rec.flourBinCount,
        threadUses: 0,
        draynorLapStage: 0,
        lumbridgeLapStage: 0,
        commandQueue: [],
        commandHead: 0,
        pendingXpDrops: [],
        pendingSelfHitsplats: [],
      };
      this.recalcWeight(player);
    }

    this.ensurePlayerArrayCapacity(player.id);
    this.metaSlabVersionById[player.id] = 0;
    this.lastTrackIdxById[player.id] = 0;
    this.lastPathKeyById[player.id] = 0;
    this.players.set(player.id, player);
    this.playerListIndex.set(player.id, this.playersList.length);
    this.playersList.push(player);
    if (!player.ephemeral) {
      this.playersByAccountId.set(player.accountId, player);
    }
    this.playersByUsernameLower.set(player.username.toLowerCase(), player);
    this.playerSpatial.insert(player);
    this.playerOccupancy.increment(player.plane, player.x, player.z);
    this.unlockedTracksSetByPlayer.set(player.id, new Set(player.unlockedTracks));
    this.playersNeedingWorldDeltas.add(player.id);
    if (player.personalTopic && ws.subscribe) {
      try {
        ws.subscribe(player.personalTopic);
      } catch {
        // ignore closed socket
      }
    }
    this.updatePlayerSector(player);

    // Send authoritative auth_ok with full player state
    this.sendJson(player, {
      t: 'auth_ok',
      state: this.buildFullPlayerSync(player),
    });

    // Immediately push self's 24B v5 S2C_PLAYER_META slab so client has self appearance/equip on frame 0
    if (ws.readyState === 1) {
      try {
        this.metaSlabScratch.length = 0;
        this.metaSlabScratch.push(this.getOrBuildMetaSlab(player));
        ws.send(encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, false), false);
      } catch {
        // ignore closed socket
      }
    }

    this.systems.onPlayerJoin(this, player);

    // Silent background bank sync on login so Quest Helper immediately knows banked items
    // right after login / F5 reload WITHOUT opening the Bank modal!
    if (!player.ephemeral && !player.isBot && player.bank.items.length > 0) {
      this.sendJson(player, {
        t: 'bank_sync',
        bank: player.bank,
      } as unknown as S2CMessage);
    }

    if (this.activeEvents.length > 0) {
      this.sendJson(player, {
        t: 'admin_fx',
        kind: 'events_sync',
        events: this.activeEvents,
      });
    }
    if (player.frozen) {
      this.sendJson(player, {
        t: 'admin_fx',
        kind: 'frozen_state',
        frozen: true,
      });
    }

    if (!player.ephemeral) {
      this.addChat(player, 'Welcome to Open OldRune!', 'game');
      if (player.tutorialStep === 0 && !player.makeoverDone) {
        this.addChat(
          player,
          'Customize your appearance to begin your adventure on Tutorial Island.',
          'game'
        );
      }
      this.notifyFriendsOfPresence(player, true);
    }

    return player;
  }

  /**
   * Called by wsServer when a WebSocket closes. Enforces authentic 10-second OSRS X-log protection
   * if a real player disconnects while actively in combat (keeps character attackable until combat ends!).
   */
  handleSocketClose(playerId: number): void {
    const player = this.players.get(playerId);
    if (!player) return;

    if (!player.ephemeral && !player.isBot && !player.dead && this.tick < player.inCombatUntilTick) {
      if (player.ws === null && player.xLogUntilTick > 0) {
        return;
      }
      if (player.ws && player.ws.unsubscribe) {
        try {
          if (player.sectorTopic) player.ws.unsubscribe(player.sectorTopic);
          if (player.personalTopic) player.ws.unsubscribe(player.personalTopic);
        } catch {
          // ignore closed socket
        }
      }
      player.ws = null;
      player.xLogUntilTick = Math.max(this.tick + XLOG_COMBAT_TICKS, player.inCombatUntilTick);
      this.db.savePlayer(player, this.tick);
      return;
    }

    this.disconnectPlayer(playerId);
  }

  /**
   * Instant Tab-Close Disconnect (`POST /api/logout` keepalive/beacon).
   * - Not in active combat (`tick >= inCombatUntilTick`): IMMEDIATELY disconnects & closes dangling WS (< 50ms offline).
   * - In active combat: detaches socket & triggers authentic 10s X-log combat protection (`handleSocketClose`).
   */
  handlePlayerTabClose(accountId: number): {
    found: boolean;
    disconnected: boolean;
    inCombat: boolean;
  } {
    const player = this.playersByAccountId.get(accountId);
    if (!player || player.isBot) {
      return { found: false, disconnected: false, inCombat: false };
    }

    const oldWs = player.ws;
    const inCombat = !player.ephemeral && !player.dead && this.tick < player.inCombatUntilTick;
    if (inCombat) {
      this.handleSocketClose(player.id);
      if (oldWs) {
        try {
          oldWs.close(1000, 'Tab closed');
        } catch {
          // ignore
        }
      }
      return { found: true, disconnected: false, inCombat: true };
    }

    this.disconnectPlayer(player.id);
    if (oldWs) {
      try {
        oldWs.close(1000, 'Tab closed');
      } catch {
        // ignore
      }
    }
    return { found: true, disconnected: true, inCombat: false };
  }

  disconnectPlayer(playerId: number): void {
    const player = this.players.get(playerId);
    if (!player) return;
    player.xLogUntilTick = 0;
    player.commandQueue.length = 0;
    player.commandHead = 0;

    // If disconnecting while mid-death animation (e.g. dual-login kick or server shutdown),
    // finalize Lumbridge/Tutorial respawn state BEFORE saving to SQLite so player never relogs dead in Wilderness!
    const wasDeadOnDisconnect = player.dead;
    const wasSpectatorOnDisconnect = Boolean(player.spectator);
    if (wasSpectatorOnDisconnect) {
      const safe = this.findNearestDryWalkable(player.plane, player.x, player.z, 128);
      player.spectator = false;
      player.flyY = 0;
      player.plane = safe.plane;
      player.x = safe.x;
      player.z = safe.z;
      player.prevX = safe.x;
      player.prevZ = safe.z;
      player.midX = safe.x;
      player.midZ = safe.z;
      this.spectatorCount = Math.max(0, this.spectatorCount - 1);
    }
    if (wasDeadOnDisconnect) {
      // Atomically finalize pending death drops / 3D Gravestone / PvP loot BEFORE resetting & saving to SQLite!
      finalizePlayerDeath(this, player);
      const dest = player.tutorialStep < 25 ? TUTORIAL_SPAWN : LUMBRIDGE_SPAWN;
      player.dead = false;
      player.currentHp = player.skills.hitpoints.level;
      player.skills.hitpoints.boostedLevel = player.currentHp;
      player.currentPrayer = player.skills.prayer.level;
      player.skills.prayer.boostedLevel = player.currentPrayer;
      player.runEnergy = 10_000;
      player.specialEnergy = 100;
      player.skullUntilTick = 0;
      player.teleblockedUntilTick = 0;
      player.inCombatUntilTick = 0;
      player.plane = dest.plane;
      player.x = dest.x;
      player.z = dest.z;
      player.prevX = dest.x;
      player.prevZ = dest.z;
      player.midX = dest.x;
      player.midZ = dest.z;
      player.pvpDamageContributors.clear();
    }

    this.systems.onPlayerLeave(this, player);

    if (!player.ephemeral && !player.isBot) {
      this.db.savePlayer(player, this.tick);
      this.playersByAccountId.delete(player.accountId);
    }

    if (player.ws && player.ws.unsubscribe) {
      try {
        if (player.sectorTopic) player.ws.unsubscribe(player.sectorTopic);
        if (player.personalTopic) player.ws.unsubscribe(player.personalTopic);
      } catch {
        // ignore closed socket
      }
    }

    this.players.delete(player.id);
    const listIdx = this.playerListIndex.get(player.id);
    if (listIdx !== undefined) {
      const last = this.playersList.pop()!;
      if (listIdx < this.playersList.length) {
        this.playersList[listIdx] = last;
        this.playerListIndex.set(last.id, listIdx);
      }
      this.playerListIndex.delete(player.id);
    }
    if (this.playersByUsernameLower.get(player.username.toLowerCase())?.id === player.id) {
      this.playersByUsernameLower.delete(player.username.toLowerCase());
    }
    this.playerSpatial.remove(player.id);
    if (!wasDeadOnDisconnect && !wasSpectatorOnDisconnect) {
      this.playerOccupancy.decrement(player.plane, player.x, player.z);
    }
    this.playersNeedingWorldDeltas.delete(player.id);
    this.clearLastPathKey(player.id);
    this.visibleEquipCache.delete(player.id);
    if (player.id < this.metaSlabVersionById.length) {
      this.metaSlabVersionById[player.id] = 0;
      this.lastTrackIdxById[player.id] = 0;
    }
    this.modalAnchorByPlayer.delete(player.id);
    this.lastPmTickByPlayer.delete(player.id);
    this.lastPublicChatMsByPlayer.delete(player.id);
    this.playersWithCommands.delete(player);
    this.dirtySaveQueue.delete(player);
    this.unlockedTracksSetByPlayer.delete(player.id);

    if (!player.ephemeral && !player.isBot && !wasSpectatorOnDisconnect) {
      this.notifyFriendsOfPresence(player, false);
    }
  }

  enqueuePlayerMessage(playerId: number, rawMsg: C2SMessage): void {
    const player = this.players.get(playerId);
    if (!player) return;
    const clean = sanitizeC2SMessage(rawMsg);
    if (!clean) return;
    const q = player.commandQueue;
    const head = player.commandHead;

    // Coalesce queued spectator_move packets per tick so 60 FPS flight NEVER drops the latest
    // position during the synchronous 600ms drain (ingress DoS limiting runs in wsServer.ts!).
    if (clean.t === 'spectator_move') {
      player.lastSpectatorMoveMs = Date.now();
      for (let i = q.length - 1; i >= head; i--) {
        const prev = q[i];
        if (prev.t === 'spectator_move') {
          q[i] = clean;
          this.playersWithCommands.add(player);
          return;
        }
        // Preserve relative ordering across toggle_spectator and slash commands (::tp / ::plane / ::spectate)
        if (prev.t === 'toggle_spectator' || prev.t === 'command') {
          break;
        }
      }
    }

    if (q.length - head >= MAX_COMMAND_QUEUE_DEPTH) return;
    q.push(clean);
    this.playersWithCommands.add(player);
  }

  // BotSpawnerHost implementation
  createBotPlayer(config: {
    username: string;
    x: number;
    z: number;
    appearance: PlayerAppearance;
    equipment: EquipmentMap;
    combatLevel: number;
  }): ServerPlayer {
    const id = this.nextPlayerId++;
    const skills = createInitialSkills();
    const player: ServerPlayer = {
      id,
      accountId: 0,
      username: config.username,
      displayName: config.username,
      rights: 0,
      isBot: true,
      ephemeral: true,
      ws: null,
      connectedAt: Date.now(),
      lastLoginAt: Date.now(),
      dirty: false,
      dirtyMask: 0,
      plane: 0,
      x: config.x,
      z: config.z,
      prevX: config.x,
      prevZ: config.z,
      midX: config.x,
      midZ: config.z,
      ran: false,
      facing: Math.floor(Math.random() * 256),
      path: [],
      pathHead: 0,
      pathRef: null,
      animId: 'idle',
      animSeq: 0,
      animUntilTick: 0,
      followPlayerId: null,
      appearance: config.appearance,
      makeoverDone: true,
      tutorialStep: 25,
      tutorialFlags: {},
      settings: { ...DEFAULT_PLAYER_SETTINGS },
      metaVersion: 1,
      metaSlab: null,
      sectorKey: getSectorKey(0, config.x, config.z),
      sectorTopic: null,
      personalTopic: null,
      lastPublicChatTick: -10,
      skills,
      combatLevel: config.combatLevel,
      totalLevel: totalLevel(skills),
      currentHp: 10,
      currentPrayer: 1,
      prayerDrainCounter: 0,
      runEnergy: 10_000,
      runEnabled: false,
      specialEnergy: 100,
      specArmed: false,
      specRegenTick: this.tick + 50,
      hpRegenTick: this.tick + 100,
      statRestoreTick: this.tick + 100,
      inventory: new Array(INVENTORY_SIZE).fill(null),
      equipment: config.equipment,
      weightKg: 0,
      bank: createEmptyBank(),
      bankOpen: false,
      openShopId: null,
      geOpen: false,
      geOffers: createEmptyGeSlots(),
      combatStyle: 'accurate',
      autoRetaliate: true,
      autocastSpell: null,
      manualCastSpell: null,
      activePrayers: [],
      quickPrayers: [],
      protectionDisabledUntilTick: 0,
      combatTargetKind: null,
      combatTargetId: null,
      lastAttackerNpcId: null,
      lastAttackerPlayerId: null,
      lastAttackedAtTick: 0,
      inCombatUntilTick: 0,
      skullUntilTick: 0,
      teleblockedUntilTick: 0,
      pvpDamageContributors: new Map(),
      xLogUntilTick: 0,
      attackDelay: 0,
      eatDelay: 0,
      potionDelay: 0,
      actionDelay: 0,
      stunUntilTick: 0,
      bindUntilTick: 0,
      dead: false,
      deathTick: 0,
      homeTpReadyAt: 0,
      pendingTeleport: null,
      pendingInteraction: null,
      activeSkilling: null,
      pendingMakeX: null,
      activeDialogue: null,
      activeClimbPrompt: null,
      quests: createEmptyQuests(),
      questPoints: 0,
      clueStepId: null,
      clueStepsDone: 0,
      activeTradeId: null,
      incomingTradeRequests: new Map(),
      friends: [],
      ignores: [],
      unlockedTracks: [],
      hopperHasWheat: false,
      flourBinCount: 0,
      threadUses: 0,
      draynorLapStage: 0,
      lumbridgeLapStage: 0,
      commandQueue: [],
      commandHead: 0,
      pendingXpDrops: [],
      pendingSelfHitsplats: [],
    };
    this.ensurePlayerArrayCapacity(id);
    this.metaSlabVersionById[id] = 0;
    this.lastTrackIdxById[id] = 0;
    this.lastPathKeyById[id] = 0;
    this.players.set(id, player);
    this.playerListIndex.set(id, this.playersList.length);
    this.playersList.push(player);
    this.playerSpatial.insert(player);
    this.playerOccupancy.increment(0, config.x, config.z);
    return player;
  }

  removeBotPlayer(playerId: number): void {
    const p = this.players.get(playerId);
    if (!p || !p.isBot) return;
    this.players.delete(playerId);
    const listIdx = this.playerListIndex.get(playerId);
    if (listIdx !== undefined) {
      const last = this.playersList.pop()!;
      if (listIdx < this.playersList.length) {
        this.playersList[listIdx] = last;
        this.playerListIndex.set(last.id, listIdx);
      }
      this.playerListIndex.delete(playerId);
    }
    this.playerSpatial.remove(playerId);
    if (!p.dead) {
      this.playerOccupancy.decrement(p.plane, p.x, p.z);
    }
    this.clearLastPathKey(playerId);
    this.visibleEquipCache.delete(playerId);
    if (playerId < this.metaSlabVersionById.length) {
      this.metaSlabVersionById[playerId] = 0;
      this.lastTrackIdxById[playerId] = 0;
    }
  }

  setBotCount(count: number, mode: 'spread' | 'hotspot' = 'spread'): number {
    return this.botManager.setCount(this, count, mode);
  }

  // ============================================================================
  // COMMAND DISPATCH & CORE INTERACTIONS
  // ============================================================================

  private processPlayerCommand(player: ServerPlayer, msg: C2SMessage): void {
    if (msg.t === 'ping') {
      this.sendJson(player, { t: 'pong', ts: msg.ts, serverTs: Date.now() });
      return;
    }

    if (msg.t === 'logout') {
      if (player.dead) {
        this.addChat(player, "You can't log out right now.", 'game');
        return;
      }
      if (this.tick < player.inCombatUntilTick) {
        this.addChat(player, "You can't log out until 10 seconds after the end of combat.", 'game');
        return;
      }
      this.sendJson(player, { t: 'logout_ok' });
      const ws = player.ws;
      this.disconnectPlayer(player.id);
      ws?.close(1000, 'Logged out');
      return;
    }

    if (msg.t === 'toggle_spectator') {
      if (!this.isAdminPlayer(player)) {
        this.addChat(player, 'Unknown command.', 'game');
        return;
      }
      const next = msg.enabled !== undefined ? msg.enabled : !player.spectator;
      const landingHint =
        !next && (msg.x !== undefined || msg.z !== undefined || msg.plane !== undefined)
          ? { x: msg.x, z: msg.z, plane: msg.plane }
          : undefined;
      this.setPlayerSpectator(player, next, landingHint);
      return;
    }

    if (msg.t === 'spectator_move') {
      this.handleSpectatorMove(player, msg);
      return;
    }

    if (msg.t === 'spectator_speed') {
      if (!this.isAdminPlayer(player)) return;
      this.handleSpectatorSpeed(player, msg.speed);
      return;
    }

    // Strict Read-Only Spectator Lockout: spectating admins CANNOT mutate world, entities, or chat!
    if (player.spectator) {
      if (msg.t === 'close_modal') {
        this.closeModals(player);
        return;
      }
      if (msg.t === 'music_unlock') {
        // Pure read-only: suppress music unlock persistence & notifications while spectating!
        return;
      }
      if (msg.t === 'meta_req') {
        const ws = player.ws;
        if (!ws || ws.readyState !== 1 || !Array.isArray(msg.ids) || msg.ids.length === 0) return;
        const limit = Math.min(64, msg.ids.length);
        this.metaSlabScratch.length = 0;
        for (let i = 0; i < limit; i++) {
          const target = this.players.get(msg.ids[i]);
          if (target && (!target.spectator || target.id === player.id)) {
            this.metaSlabScratch.push(this.getOrBuildMetaSlab(target));
          }
        }
        if (this.metaSlabScratch.length > 0) {
          if (this.publishTopicFn && player.personalTopic) {
            this.publishTopicFn(
              player.personalTopic,
              encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, true)
            );
          } else {
            try {
              ws.send(encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, false), false);
            } catch {
              // ignore closed socket
            }
          }
        }
        return;
      }
      if (msg.t === 'command') {
        this.handleSlashCommand(player, msg.text);
        return;
      }
      if (msg.t === 'chat_public' && msg.text.trim().startsWith('::')) {
        this.handleSlashCommand(player, msg.text.trim());
        return;
      }
      this.addChat(
        player,
        'Spectator mode is read-only. Type ::spectate or click Exit Spectator to interact.',
        'game'
      );
      return;
    }

    // Wave 16D Spigot Freeze Lockout: frozen players cannot move, attack, teleport, bank, trade, drop, or use items!
    if (player.frozen) {
      if (msg.t === 'close_modal') {
        this.closeModals(player);
        return;
      }
      if (msg.t === 'chat_public') {
        this.handlePublicChat(player, msg.text);
        return;
      }
      if (msg.t === 'chat_pm') {
        this.handlePrivateMessage(player, msg.toUsername, msg.text);
        return;
      }
      if (msg.t === 'command') {
        this.handleSlashCommand(player, msg.text);
        return;
      }
      if (msg.t === 'meta_req') {
        const ws = player.ws;
        if (!ws || ws.readyState !== 1 || !Array.isArray(msg.ids) || msg.ids.length === 0) return;
        const limit = Math.min(64, msg.ids.length);
        this.metaSlabScratch.length = 0;
        for (let i = 0; i < limit; i++) {
          const target = this.players.get(msg.ids[i]);
          if (target && (!target.spectator || target.id === player.id)) {
            this.metaSlabScratch.push(this.getOrBuildMetaSlab(target));
          }
        }
        if (this.metaSlabScratch.length > 0) {
          if (this.publishTopicFn && player.personalTopic) {
            this.publishTopicFn(
              player.personalTopic,
              encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, true)
            );
          } else {
            try {
              ws.send(encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, false), false);
            } catch {
              // ignore closed socket
            }
          }
        }
        return;
      }
      if (msg.t === 'music_unlock') {
        return;
      }
      this.addChat(player, 'You are frozen by an administrator.', 'alert');
      return;
    }

    // Wave 16E EssentialsX Jail Lockout: jailed players stay inside Port Sarim Jail until unjailed!
    if (player.jailed) {
      if (msg.t === 'close_modal') {
        this.closeModals(player);
        return;
      }
      if (msg.t === 'chat_public') {
        this.handlePublicChat(player, msg.text);
        return;
      }
      if (msg.t === 'chat_pm') {
        this.handlePrivateMessage(player, msg.toUsername, msg.text);
        return;
      }
      if (msg.t === 'command') {
        this.handleSlashCommand(player, msg.text);
        return;
      }
      if (msg.t === 'meta_req' || msg.t === 'music_unlock') {
        return;
      }
      this.addChat(player, 'You are jailed and cannot leave your cell.', 'alert');
      return;
    }

    // Authentic OSRS Death Collapse Lockout (ticks T..T+3 before finalizePlayerDeath at deathTick):
    // Keeps equipment/visuals intact during the 4-tick collapse animation while strictly blocking
    // ALL movement, combat, drops, item moves/uses, equip/unequip, banking, GE, shop, trade,
    // alchemy, prayers, teleports, and commands so ZERO item-duping or drop-evasion is possible!
    if (player.dead) {
      const allowedWhileDead =
        msg.t === 'chat_public' ||
        msg.t === 'chat_pm' ||
        msg.t === 'friend_add' ||
        msg.t === 'friend_remove' ||
        msg.t === 'ignore_add' ||
        msg.t === 'ignore_remove' ||
        msg.t === 'meta_req' ||
        msg.t === 'music_unlock' ||
        msg.t === 'tutorial_tab_opened' ||
        msg.t === 'close_modal' ||
        msg.t === 'items_kept_on_death_req' ||
        ((msg.t === 'inv_use' ||
          msg.t === 'interact_npc' ||
          msg.t === 'interact_object' ||
          msg.t === 'interact_ground' ||
          msg.t === 'interact_player') &&
          msg.action === 'Examine');
      if (!allowedWhileDead) {
        return;
      }
    }

    // Block targeting a vanished spectating admin by any other player (treat as offline!)
    if (msg.t === 'cast_spell_player') {
      const target = this.players.get(msg.targetPlayerId);
      if (!target || target.spectator) return;
    } else if (msg.t === 'trade_request') {
      const target = this.players.get(msg.targetPlayerId);
      if (!target || target.spectator) return;
    } else if (msg.t === 'trade_accept_request') {
      const target = this.players.get(msg.fromPlayerId);
      if (!target || target.spectator) return;
    }

    // Strictly idempotent server-authoritative Tutorial Island Skip:
    // No-ops if dead or already graduated (step >= 25), blocks mid-trade, dismisses modals/teleports cleanly.
    if (msg.t === 'skip_tutorial' || msg.t === 'tutorial_veteran_skip') {
      if (player.dead || player.tutorialStep >= 25) return;
      if (player.activeTradeId) {
        this.addChat(player, 'You cannot do that while in a trade.', 'game');
        return;
      }
      player.pendingTeleport = null;
      this.dismissOpenModals(player);
      if (!this.systems.handleMessage(this, player, msg)) {
        skipTutorialToLumbridge(this, player);
      }
      return;
    }

    // Fast O(1) cache for Grand Exchange search queries (prevents 10k keystroke ICU localeCompare CPU DoS!)
    if (msg.t === 'ge_search' && !player.activeTradeId) {
      const qKey = msg.query.trim().toLowerCase();
      const cached = this.geSearchJsonCache.get(qKey);
      if (cached && this.tick - cached.tick < 50) {
        if (player.ws && player.ws.readyState === 1) {
          if (this.publishTopicFn && player.personalTopic) {
            this.publishTopicFn(player.personalTopic, cached.json);
          } else {
            try {
              player.ws.send(cached.json, false);
            } catch {
              // ignore
            }
          }
        }
        return;
      }
      this.activeGeSearchCacheKey = qKey;
      try {
        this.systems.handleMessage(this, player, msg);
      } finally {
        this.activeGeSearchCacheKey = null;
      }
      return;
    }

    // Let server/systems/* handle gameplay messages first
    const prevMetaVer = player.metaVersion;
    if (this.systems.handleMessage(this, player, msg)) {
      if (player.metaVersion !== prevMetaVer && !player.spectator) {
        player.metaSlab = null;
        this.tickMetaDirtyPlayers.push(player);
      }
      return;
    }

    // Core GameWorld message handlers
    switch (msg.t) {
      case 'walk': {
        if (player.dead || this.tick < player.stunUntilTick) return;
        if (this.tick < player.bindUntilTick) {
          this.addChat(player, 'A magical force stops you from moving.', 'game');
          return;
        }
        this.clearPlayerActions(player, false);
        this.queuePathTo(player, msg.x, msg.z);
        break;
      }

      case 'toggle_run': {
        const next = msg.enabled !== undefined ? msg.enabled : !player.runEnabled;
        if (next && player.runEnergy < 100) {
          player.runEnabled = false;
          this.addChat(player, 'You do not have enough run energy to run.', 'game');
        } else {
          player.runEnabled = next;
          this.markDirty(player, DirtyFlag.STATE);
          if (player.runEnabled && player.tutorialStep < 25) {
            this.notifyTutorialEvent(player, { kind: 'run_toggled' });
          }
        }
        break;
      }

      case 'interact_object': {
        const obj = this.map.objectsById.get(msg.objectId);
        if (!obj) {
          const fire = this.fires.get(msg.objectId);
          if (!fire || fire.plane !== player.plane) return;
          if (msg.action === 'Examine') {
            this.addChat(player, 'A crackling campfire. Warm enough to cook food.', 'game');
            return;
          }
          if (player.dead) return;
          this.clearPlayerActions(player, false);
          player.pendingInteraction = {
            kind: 'object',
            objectId: fire.id,
            action: msg.action,
            x: fire.x,
            z: fire.z,
            plane: fire.plane,
          };
          if (!isAdjacentToFootprint(this.map, player.plane, player.x, player.z, fire.x, fire.z, 1, 1, false)) {
            this.queuePathTo(player, fire.x, fire.z, { adjacent: true });
          }
          return;
        }
        if (obj.plane !== player.plane) return;
        if (msg.action === 'Examine') {
          this.addChat(player, obj.examine, 'game');
          return;
        }
        if (player.dead) return;
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'object',
          objectId: obj.id,
          action: msg.action,
          x: obj.x,
          z: obj.z,
          plane: obj.plane,
        };
        const cardinalOnly = CARDINAL_INTERACT_CATEGORIES.has(obj.category);
        if (!isAdjacentToFootprint(this.map, player.plane, player.x, player.z, obj.x, obj.z, obj.width, obj.depth, cardinalOnly)) {
          const shipWalkX =
            obj.category === 'ship_charter' &&
            obj.transition &&
            isWalkableTile(this.map, obj.plane, obj.transition.fromX, obj.transition.fromZ)
              ? obj.transition.fromX
              : obj.x;
          const shipWalkZ =
            obj.category === 'ship_charter' &&
            obj.transition &&
            isWalkableTile(this.map, obj.plane, obj.transition.fromX, obj.transition.fromZ)
              ? obj.transition.fromZ
              : obj.z;
          this.queuePathTo(player, shipWalkX, shipWalkZ, {
            adjacent: shipWalkX === obj.x && shipWalkZ === obj.z,
            cardinalOnly,
            targetWidth: obj.width,
            targetDepth: obj.depth,
          });
        }
        break;
      }

      case 'interact_wall': {
        const wall = this.map.wallsById.get(msg.wallId);
        if (!wall || wall.plane !== player.plane) return;
        if (msg.action === 'Examine') {
          this.addChat(player, wall.examine ?? 'A sturdy structure.', 'game');
          return;
        }
        if (player.dead) return;
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'wall',
          wallId: wall.id,
          action: msg.action,
          x: wall.x,
          z: wall.z,
          plane: wall.plane,
        };
        if (!isAdjacentToWall(wall, player.x, player.z)) {
          player.path = findPathBFS(this.map, player.plane, player.x, player.z, wall.x, wall.z, {
            goalPredicate: (gx, gz) => isAdjacentToWall(wall, gx, gz),
          });
        }
        break;
      }

      case 'interact_npc': {
        const npc = this.npcs.get(msg.npcId);
        if (!npc || npc.dead || npc.plane !== player.plane) return;
        if (msg.action === 'Examine') {
          this.addChat(player, npc.archetype.examine, 'game');
          return;
        }
        if (player.dead) return;
        this.clearPlayerActions(player, msg.action === 'Attack');
        player.pendingInteraction = {
          kind: 'npc',
          npcId: npc.id,
          action: msg.action,
        };
        if (!this.isPlayerNearNpc(player, npc)) {
          this.queuePathTo(player, npc.x, npc.z, {
            adjacent: true,
            targetWidth: npc.archetype.size,
            targetDepth: npc.archetype.size,
          });
        }
        break;
      }

      case 'interact_ground': {
        const g = this.groundItems.get(msg.groundId);
        if (!g || g.plane !== player.plane) return;
        if (g.ownerPlayerId !== null && g.ownerPlayerId !== player.id) return;
        if (msg.action === 'Examine') {
          const def = ITEMS_BY_ID[g.itemId];
          this.addChat(player, def?.examine ?? 'An item on the ground.', 'game');
          return;
        }
        if (player.dead) return;
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'ground',
          groundId: g.id,
          action: 'Take',
          x: g.x,
          z: g.z,
          plane: g.plane,
        };
        if (player.x !== g.x || player.z !== g.z) {
          this.queuePathTo(player, g.x, g.z);
        }
        break;
      }

      case 'interact_player': {
        const target = this.players.get(msg.playerId);
        if (!target || target.spectator || target.id === player.id || target.plane !== player.plane) return;
        if (msg.action === 'Examine') {
          this.addChat(
            player,
            `${target.displayName} (level-${target.combatLevel})`,
            'game'
          );
          return;
        }
        if (player.dead) return;
        if (msg.action === 'Follow') {
          this.clearPlayerActions(player, false);
          player.followPlayerId = target.id;
          this.addChat(player, `Following ${target.displayName}.`, 'game');
          return;
        }
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'player',
          playerId: target.id,
          action: msg.action,
        };
        if (Math.max(Math.abs(target.x - player.x), Math.abs(target.z - player.z)) > 1) {
          this.queuePathTo(player, target.x, target.z, { adjacent: true });
        }
        break;
      }

      case 'item_on_object': {
        if (player.dead) return;
        const obj = this.map.objectsById.get(msg.objectId);
        // Also support using raw food on dynamic player fires (objectId >= 50000)!
        if (!obj) {
          const fire = this.fires.get(msg.objectId);
          if (!fire || fire.plane !== player.plane) return;
          this.clearPlayerActions(player, false);
          player.pendingInteraction = {
            kind: 'item_on_object',
            slot: msg.slot,
            objectId: fire.id,
            x: fire.x,
            z: fire.z,
            plane: fire.plane,
          };
          if (!isAdjacentToFootprint(this.map, player.plane, player.x, player.z, fire.x, fire.z, 1, 1, false)) {
            this.queuePathTo(player, fire.x, fire.z, { adjacent: true });
          }
          return;
        }
        if (obj.plane !== player.plane) return;
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'item_on_object',
          slot: msg.slot,
          objectId: obj.id,
          x: obj.x,
          z: obj.z,
          plane: obj.plane,
        };
        if (!isAdjacentToFootprint(this.map, player.plane, player.x, player.z, obj.x, obj.z, obj.width, obj.depth, false)) {
          this.queuePathTo(player, obj.x, obj.z, {
            adjacent: true,
            targetWidth: obj.width,
            targetDepth: obj.depth,
          });
        }
        break;
      }

      case 'item_on_npc': {
        if (player.dead) return;
        const npc = this.npcs.get(msg.npcId);
        if (!npc || npc.dead || npc.plane !== player.plane) return;
        this.clearPlayerActions(player, false);
        player.pendingInteraction = {
          kind: 'item_on_npc',
          slot: msg.slot,
          npcId: npc.id,
        };
        if (!this.isPlayerNearNpc(player, npc)) {
          this.queuePathTo(player, npc.x, npc.z, {
            adjacent: true,
            targetWidth: npc.archetype.size,
            targetDepth: npc.archetype.size,
          });
        }
        break;
      }

      case 'climb_choice': {
        this.handleClimbChoice(player, msg.objectId, msg.direction);
        break;
      }

      case 'inv_swap': {
        if (player.dead || player.activeTradeId) return; // Anti-dupe: block inventory reorder when dead or mid-trade!
        const { fromSlot, toSlot } = msg;
        if (
          fromSlot < 0 ||
          fromSlot >= INVENTORY_SIZE ||
          toSlot < 0 ||
          toSlot >= INVENTORY_SIZE ||
          fromSlot === toSlot
        ) {
          return;
        }
        const tmp = player.inventory[fromSlot];
        player.inventory[fromSlot] = player.inventory[toSlot];
        player.inventory[toSlot] = tmp;
        player.dirty = true;
        this.sendInventory(player);
        break;
      }

      case 'dialogue_continue': {
        this.advanceDialogue(player);
        break;
      }

      case 'dialogue_option': {
        this.selectDialogueOption(player, msg.optionId);
        break;
      }

      case 'close_modal': {
        this.closeModals(player);
        break;
      }

      case 'chat_public': {
        this.handlePublicChat(player, msg.text);
        break;
      }

      case 'chat_pm': {
        this.handlePrivateMessage(player, msg.toUsername, msg.text);
        break;
      }

      case 'friend_add': {
        this.handleFriendAdd(player, msg.username);
        break;
      }

      case 'friend_remove': {
        this.handleFriendRemove(player, msg.username);
        break;
      }

      case 'ignore_add': {
        this.handleIgnoreAdd(player, msg.username);
        break;
      }

      case 'ignore_remove': {
        this.handleIgnoreRemove(player, msg.username);
        break;
      }

      case 'emote': {
        if (player.dead) return;
        let resolvedAnim: AnimId | null = null;
        if (msg.emoteId) {
          const def = F2P_EMOTE_BY_ID.get(msg.emoteId);
          if (!def) return;
          if (def.unlockSource && def.unlockSource !== 'starter') {
            const flagKey =
              def.unlockSource === 'below_ice_mountain'
                ? 'emote_flex_unlocked'
                : `emote_${def.unlockSource}_unlocked`;
            const questUnlocked =
              def.unlockSource === 'below_ice_mountain' &&
              (player.quests.below_ice_mountain ?? 0) >=
                (QUESTS_BY_ID.below_ice_mountain?.completeStage ?? 5);
            if (!player.tutorialFlags[flagKey] && !questUnlocked && !this.isAdminPlayer(player)) {
              this.addChat(player, `You haven't unlocked the ${def.name} emote yet.`, 'game');
              return;
            }
          }
          resolvedAnim = def.animId;
        } else if (VALID_EMOTES.has(msg.animId)) {
          resolvedAnim = msg.animId;
        }
        if (!resolvedAnim) return;
        if (player.activeSkilling?.kind === 'home_teleport') {
          player.activeSkilling = null;
        }
        this.playPlayerAnim(player, resolvedAnim, 4);
        if (player.tutorialStep < 25) {
          this.notifyTutorialEvent(player, { kind: 'emote_performed' });
        }
        break;
      }

      case 'set_quick_prayers': {
        const clean: PrayerId[] = [];
        for (let i = 0; i < msg.prayers.length; i++) {
          const pid = msg.prayers[i];
          const def = PRAYERS_BY_ID[pid];
          if (def && !clean.includes(pid)) {
            clean.push(pid);
          }
        }
        player.quickPrayers = clean;
        this.markDirty(player, DirtyFlag.STATE);
        this.savePlayerDirty(player, false);
        this.sendJson(player, { t: 'state_sync', state: { quickPrayers: player.quickPrayers } });
        this.addChat(player, 'Your quick-prayers have been saved.', 'game');
        break;
      }

      case 'items_kept_on_death_req': {
        const skulled = this.isSkulled(player);
        const protectItem = player.activePrayers.includes('protect_item');
        const keepCount = (skulled ? 0 : 3) + (protectItem ? 1 : 0);
        const wildy = getWildernessLevel(player.x, player.z, player.plane);
        const untradeables: ItemStack[] = [];
        const candidates: { itemId: string; qty: number; noted?: boolean; unitValue: number }[] = [];
        const collect = (s: ItemStack | null | undefined) => {
          if (!s || s.qty <= 0) return;
          const def = ITEMS_BY_ID[s.itemId];
          const unitValue = def?.value ?? 0;
          if (def && !def.tradeable) {
            untradeables.push({ itemId: s.itemId, qty: s.qty, noted: s.noted });
            return;
          }
          if (def?.stackable || s.noted) {
            candidates.push({ itemId: s.itemId, qty: s.qty, noted: s.noted, unitValue });
          } else {
            const count = Math.min(INVENTORY_SIZE, Math.max(1, Math.floor(s.qty)));
            for (let k = 0; k < count; k++) {
              candidates.push({ itemId: s.itemId, qty: 1, unitValue });
            }
          }
        };
        for (let i = 0; i < player.inventory.length; i++) collect(player.inventory[i]);
        for (const st of Object.values(player.equipment)) collect(st);
        candidates.sort((a, b) => b.unitValue - a.unitValue);
        const kept: ItemStack[] = [...untradeables];
        const lost: ItemStack[] = [];
        let rem = keepCount;
        let riskValueGp = 0;
        for (const c of candidates) {
          if (rem > 0) {
            kept.push({ itemId: c.itemId, qty: 1, noted: c.noted });
            rem--;
            if (c.qty > 1) {
              lost.push({ itemId: c.itemId, qty: c.qty - 1, noted: c.noted });
              riskValueGp += c.unitValue * (c.qty - 1);
            }
          } else {
            lost.push({ itemId: c.itemId, qty: c.qty, noted: c.noted });
            riskValueGp += c.unitValue * c.qty;
          }
        }
        const isSafeArea = isSafeDeathArea(player);
        const goesToGravestone = !isSafeArea && wildy === 0;
        const gravestoneFeeGp = isSafeArea ? 0 : computeLostStacksGravestoneFee(lost);
        this.sendJson(player, {
          t: 'kept_on_death_open',
          skulled,
          protectItem,
          wildernessLevel: wildy,
          kept: isSafeArea ? [...kept, ...lost] : kept,
          lost: isSafeArea ? [] : lost,
          riskValueGp: isSafeArea ? 0 : riskValueGp,
          gravestoneFeeGp,
          isSafeArea,
          goesToGravestone,
        });
        break;
      }

      case 'music_unlock': {
        if (
          typeof msg.trackId === 'string' &&
          MUSIC_TRACK_ID_RE.test(msg.trackId) &&
          player.unlockedTracks.length < MAX_UNLOCKED_TRACKS
        ) {
          const set = this.unlockedTracksSetByPlayer.get(player.id);
          if (set ? !set.has(msg.trackId) : !player.unlockedTracks.includes(msg.trackId)) {
            set?.add(msg.trackId);
            player.unlockedTracks.push(msg.trackId);
            this.markDirty(player, DirtyFlag.STATE);
          }
        }
        break;
      }

      case 'command': {
        this.handleSlashCommand(player, msg.text);
        break;
      }

      case 'meta_req': {
        const ws = player.ws;
        if (!ws || ws.readyState !== 1 || !Array.isArray(msg.ids) || msg.ids.length === 0) return;
        const limit = Math.min(64, msg.ids.length);
        this.metaSlabScratch.length = 0;
        for (let i = 0; i < limit; i++) {
          const target = this.players.get(msg.ids[i]);
          if (target && (!target.spectator || target.id === player.id)) {
            this.metaSlabScratch.push(this.getOrBuildMetaSlab(target));
          }
        }
        if (this.metaSlabScratch.length > 0) {
          if (this.publishTopicFn && player.personalTopic) {
            this.publishTopicFn(
              player.personalTopic,
              encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, true)
            );
          } else {
            try {
              ws.send(encodePlayerMetaBatchFromSlabs(this.metaSlabScratch, false), false);
            } catch {
              // ignore closed socket
            }
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private isPlayerNearNpc(player: ServerPlayer, npc: ServerNpc): boolean {
    const size = npc.archetype.size;
    // Multi-tile NPC is SW-anchored: occupies [npc.x .. npc.x + size - 1], [npc.z - size + 1 .. npc.z]
    const minX = npc.x;
    const maxX = npc.x + size - 1;
    const minZ = npc.z - size + 1;
    const maxZ = npc.z;
    const cx = Math.max(minX, Math.min(maxX, player.x));
    const cz = Math.max(minZ, Math.min(maxZ, player.z));
    const dist = Math.max(Math.abs(cx - player.x), Math.abs(cz - player.z));
    return dist <= 1;
  }

  private checkPendingInteractionArrival(player: ServerPlayer): void {
    const inter = player.pendingInteraction;
    if (!inter) return;

    if (inter.kind === 'wall') {
      const wall = this.map.wallsById.get(inter.wallId);
      if (!wall || wall.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      if (isAdjacentToWall(wall, player.x, player.z)) {
        player.pendingInteraction = null;
        player.path.length = 0;
    this.clearLastPathKey(player.id);
        this.faceTile(player, wall.x, wall.z);
        this.handleWallInteraction(player, wall);
      }
      return;
    }

    if (inter.kind === 'object') {
      const obj = this.map.objectsById.get(inter.objectId);
      if (!obj) {
        const fire = this.fires.get(inter.objectId);
        if (!fire || fire.plane !== player.plane) {
          player.pendingInteraction = null;
          return;
        }
        if (isAdjacentToFootprint(this.map, player.plane, player.x, player.z, fire.x, fire.z, 1, 1, false)) {
          player.pendingInteraction = null;
          player.path.length = 0;
    this.clearLastPathKey(player.id);
          this.faceTile(player, fire.x, fire.z);
          this.systems.handleInteractionArrived(this, player, inter);
        }
        return;
      }
      if (obj.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const cardinalOnly = CARDINAL_INTERACT_CATEGORIES.has(obj.category);
      const isShipCharter = obj.category === 'ship_charter';
      let arrived = isAdjacentToFootprint(
        this.map,
        player.plane,
        player.x,
        player.z,
        obj.x,
        obj.z,
        obj.width,
        obj.depth,
        cardinalOnly
      );
      if (!arrived && isShipCharter) {
        // Moored sailing ships sit in open water beside wooden piers (up to 4-7 tiles from pier edge)
        const cx = Math.max(obj.x, Math.min(obj.x + obj.width - 1, player.x));
        const cz = Math.max(obj.z, Math.min(obj.z + obj.depth - 1, player.z));
        const cheb = Math.max(Math.abs(cx - player.x), Math.abs(cz - player.z));
        const atGangplank =
          obj.transition !== undefined &&
          Math.max(Math.abs(obj.transition.fromX - player.x), Math.abs(obj.transition.fromZ - player.z)) <= 2;
        arrived = atGangplank || cheb <= 4 || (cheb <= 8 && player.path.length === 0);
      }
      if (arrived) {
        player.pendingInteraction = null;
        player.path.length = 0;
        this.clearLastPathKey(player.id);
        this.faceTile(player, obj.x, obj.z);
        if (obj.category === 'stile' && inter.action.toLowerCase().includes('climb')) {
          this.handleStileObjectInteraction(player, obj);
        } else if (!this.tryHandlePlaneTransition(player, obj, inter.action)) {
          this.systems.handleInteractionArrived(this, player, inter);
        }
      }
      return;
    }

    if (inter.kind === 'ground') {
      const g = this.groundItems.get(inter.groundId);
      if (!g || g.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const dist = Math.max(Math.abs(player.x - g.x), Math.abs(player.z - g.z));
      const tileWalkable = isWalkableTile(this.map, g.plane, g.x, g.z);
      if (dist === 0 || (!tileWalkable && dist <= 1)) {
        player.pendingInteraction = null;
        player.path.length = 0;
    this.clearLastPathKey(player.id);
        this.pickupGroundItem(player, g);
      }
      return;
    }

    if (inter.kind === 'item_on_object') {
      const obj = this.map.objectsById.get(inter.objectId);
      const w = obj?.width ?? 1;
      const d = obj?.depth ?? 1;
      if (isAdjacentToFootprint(this.map, player.plane, player.x, player.z, inter.x, inter.z, w, d, false)) {
        player.pendingInteraction = null;
        player.path.length = 0;
    this.clearLastPathKey(player.id);
        this.faceTile(player, inter.x, inter.z);
        this.systems.handleInteractionArrived(this, player, inter);
      }
      return;
    }

    if (inter.kind === 'npc' || inter.kind === 'item_on_npc') {
      const npc = this.npcs.get(inter.npcId);
      if (!npc || npc.dead || npc.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      if (this.isPlayerNearNpc(player, npc)) {
        player.pendingInteraction = null;
        player.path.length = 0;
    this.clearLastPathKey(player.id);
        this.faceTile(player, npc.x, npc.z);
        if (inter.kind === 'npc' && npc.typeId === 'hans' && inter.action.toLowerCase() === 'age') {
          openHansAgeDialogue(this, player, npc);
        } else {
          this.systems.handleInteractionArrived(this, player, inter);
        }
      }
      return;
    }

    if (inter.kind === 'player') {
      const target = this.players.get(inter.playerId);
      if (!target || target.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const dist = Math.max(Math.abs(target.x - player.x), Math.abs(target.z - player.z));
      if (dist <= 2) {
        player.pendingInteraction = null;
        player.path.length = 0;
    this.clearLastPathKey(player.id);
        this.faceTile(player, target.x, target.z);
        this.systems.handleInteractionArrived(this, player, inter);
      }
      return;
    }

    if (inter.kind === 'spell_npc') {
      const npc = this.npcs.get(inter.npcId);
      if (!npc || npc.dead || npc.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const dist = Math.max(Math.abs(npc.x - player.x), Math.abs(npc.z - player.z));
      if (dist <= 10 && this.hasLineOfSight(player.plane, player.x, player.z, npc.x, npc.z)) {
        player.pendingInteraction = null;
        player.path.length = 0;
        this.clearLastPathKey(player.id);
        this.faceTile(player, npc.x, npc.z);
        this.systems.handleInteractionArrived(this, player, inter);
      }
      return;
    }

    if (inter.kind === 'spell_player') {
      const target = this.players.get(inter.targetPlayerId);
      if (!target || target.dead || target.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const dist = Math.max(Math.abs(target.x - player.x), Math.abs(target.z - player.z));
      if (dist <= 10 && this.hasLineOfSight(player.plane, player.x, player.z, target.x, target.z)) {
        player.pendingInteraction = null;
        player.path.length = 0;
        this.clearLastPathKey(player.id);
        this.faceTile(player, target.x, target.z);
        this.systems.handleInteractionArrived(this, player, inter);
      }
      return;
    }

    if (inter.kind === 'spell_ground') {
      const g = this.groundItems.get(inter.groundId);
      if (!g || g.plane !== player.plane) {
        player.pendingInteraction = null;
        return;
      }
      const dist = Math.max(Math.abs(g.x - player.x), Math.abs(g.z - player.z));
      if (dist <= 10 && this.hasLineOfSight(player.plane, player.x, player.z, g.x, g.z)) {
        player.pendingInteraction = null;
        player.path.length = 0;
        this.clearLastPathKey(player.id);
        this.faceTile(player, g.x, g.z);
        this.systems.handleInteractionArrived(this, player, inter);
      }
    }
  }

  // ============================================================================
  // DOORS, GATES, AL KHARID 10GP TOLL GATE & MULTI-PLANE STAIRS/LADDERS
  // ============================================================================

  private handleStileObjectInteraction(player: ServerPlayer, obj: WorldObjectDef): void {
    const wall = this.stileWallByTileKey.get((obj.plane << 20) | (obj.z << 10) | obj.x);
    if (wall) {
      this.handleWallInteraction(player, wall);
      return;
    }
    const dx = Math.sign(obj.x - player.x);
    const dz = Math.sign(obj.z - player.z);
    const targetX = obj.x + (dx !== 0 ? dx : 0);
    const targetZ = obj.z + (dz !== 0 ? dz : 0);
    const dest = isWalkableTile(this.map, obj.plane, targetX, targetZ)
      ? { x: targetX, z: targetZ }
      : this.findNearestWalkable(obj.plane, obj.x, obj.z, 3);
    this.playPlayerAnim(player, 'emote_jump', 2);
    this.sendSfx(player, 'door_open');
    this.teleportPlayer(player, obj.plane, dest.x, dest.z);
    this.addChat(player, 'You climb over the stile.', 'game');
  }

  private handleWallInteraction(player: ServerPlayer, wall: WallEdgeDef): void {
    // 0. Farm / Pasture Stile (hop across to opposite side)
    if (wall.kind === 'stile') {
      let destX = player.x;
      let destZ = player.z;
      if (wall.edge === 'N' || wall.edge === 'S') {
        const boundaryZ = wall.edge === 'N' ? wall.z : wall.z + 1;
        destZ = player.z < boundaryZ ? boundaryZ : boundaryZ - 1;
      } else {
        const boundaryX = wall.edge === 'W' ? wall.x : wall.x + 1;
        destX = player.x < boundaryX ? boundaryX : boundaryX - 1;
      }
      if (isWalkableTile(this.map, wall.plane, destX, destZ)) {
        this.playPlayerAnim(player, 'emote_jump', 2);
        this.sendSfx(player, 'door_open');
        this.teleportPlayer(player, wall.plane, destX, destZ);
        this.addChat(player, 'You climb over the stile.', 'game');
      }
      return;
    }

    // 1. Al Kharid 10 gp Toll Gate (FREE permanently after completing Prince Ali Rescue!)
    if (wall.tollCostGp && wall.tollCostGp > 0) {
      const princeAliComplete =
        (player.quests.prince_ali_rescue ?? 0) >=
        (QUESTS_BY_ID.prince_ali_rescue?.completeStage ?? 5);
      const cost = princeAliComplete ? 0 : wall.tollCostGp;
      if (cost > 0 && this.countItem(player, 'coins') < cost) {
        this.sendDialogue(player, {
          npcName: 'Border Guard',
          npcModelId: 'guard',
          lines: [
            `You must pay a toll of ${cost} gold coins to pass through this gate.`,
            'You can also walk north around the desert canyon for free.',
          ],
        });
        return;
      }
      if (cost > 0) {
        this.removeItem(player, 'coins', cost);
        this.sendSfx(player, 'coins');
      }
      this.toggleDoor(wall.id, true, 8);
      this.playPlayerAnim(player, 'open_interact', 1);
      // Step player cleanly across the Al Kharid border (edge-aware for E/W/N/S toll gates)
      let destX = wall.x;
      let destZ = wall.z;
      if (wall.edge === 'N' || wall.edge === 'S') {
        const boundaryZ = wall.edge === 'N' ? wall.z : wall.z + 1;
        destZ = player.z < boundaryZ ? boundaryZ : boundaryZ - 1;
      } else {
        const boundaryX = wall.edge === 'W' ? wall.x : wall.x + 1;
        destX = player.x < boundaryX ? boundaryX : boundaryX - 1;
      }
      const safe = isWalkableTile(this.map, wall.plane, destX, destZ)
        ? { x: destX, z: destZ }
        : this.findNearestWalkable(wall.plane, destX, destZ, 3);
      this.teleportPlayer(player, wall.plane, safe.x, safe.z);
      this.addChat(
        player,
        cost > 0
          ? `You pay the guard ${cost} coins and pass through the Al Kharid gate.`
          : 'The guards salute you and let you pass through the Al Kharid gate for free!',
        'game'
      );
      return;
    }

    // 2. Tutorial Island Gated Doors
    if (wall.tutorialGateStep !== undefined && player.tutorialStep < 25) {
      if (!this.systems.canPassTutorialGate(this, player, wall)) {
        return;
      }
    }

    // 3. Toggle Door / Gate cleanly
    this.playPlayerAnim(player, 'open_interact', 1);
    const nowOpen = this.toggleDoor(wall.id);
    if (nowOpen && player.tutorialStep < 25) {
      this.notifyTutorialEvent(player, { kind: 'door_passed', wallId: wall.id });
    }
  }

  private tryHandlePlaneTransition(
    player: ServerPlayer,
    obj: WorldObjectDef,
    action: string
  ): boolean {
    // Delegate Wave 4 scripted boss/fairy portals to handleBonusObjectInteract for authentic messages & checks
    if (
      obj.questTag === 'kbd_lever_in' ||
      obj.questTag === 'kbd_lever_out' ||
      obj.questTag === 'zanaris_shed_door' ||
      obj.questTag === 'zanaris_exit_portal'
    ) {
      return false;
    }
    const tr = obj.transition;
    if (!tr) return false;

    const lowerAction = action.toLowerCase();
    const isTransitionAction =
      lowerAction.includes('climb') ||
      lowerAction.includes('cross') ||
      lowerAction.includes('charter') ||
      lowerAction.includes('pay-fare') ||
      lowerAction.includes('board') ||
      lowerAction.includes('sail') ||
      lowerAction === 'open' ||
      lowerAction === 'enter' ||
      lowerAction === 'exit' ||
      lowerAction === 'use' ||
      lowerAction === 'teleport' ||
      lowerAction === 'pull';
    if (!isTransitionAction) return false;

    const resolveSafeDest = (dest: { plane: Plane; x: number; z: number }): { plane: Plane; x: number; z: number } => {
      if (isWalkableTile(this.map, dest.plane, dest.x, dest.z)) return dest;
      const safe = this.findNearestWalkable(dest.plane, dest.x, dest.z, 6);
      return { plane: dest.plane, x: safe.x, z: safe.z };
    };

    // Tutorial gate check
    if (tr.tutorialMinStep !== undefined && player.tutorialStep < tr.tutorialMinStep) {
      this.addChat(player, 'Complete your current instructor task before going this way.', 'game');
      return true;
    }

    // Quest / Item gate check (supports all 6 Elemental Altars w/ Talisman OR Tiara, Brass Key Hut, Quest portals!)
    if (tr.reqQuestId || tr.reqItemId) {
      const reqQuestDef = tr.reqQuestId ? QUESTS_BY_ID[tr.reqQuestId as QuestId] : undefined;
      const questDone = tr.reqQuestId
        ? (player.quests[tr.reqQuestId as QuestId] ?? 0) >= (reqQuestDef?.completeStage ?? 4)
        : false;
      let hasItem = tr.reqItemId ? this.countItem(player, tr.reqItemId) > 0 : false;
      let tiaraName: string | null = null;
      if (tr.reqItemId && tr.reqItemId.endsWith('_talisman')) {
        const tiaraId = tr.reqItemId.replace('_talisman', '_tiara');
        if (ITEMS_BY_ID[tiaraId]) {
          tiaraName = ITEMS_BY_ID[tiaraId].name;
          if (player.equipment.head?.itemId === tiaraId || this.countItem(player, tiaraId) > 0) {
            hasItem = true;
          }
        }
      }
      if (!questDone && !hasItem) {
        const itemLabel = tr.reqItemId ? (ITEMS_BY_ID[tr.reqItemId]?.name ?? tr.reqItemId.replace(/_/g, ' ')) : null;
        const questLabel = reqQuestDef?.name ?? tr.reqQuestId ?? null;
        let msgText: string;
        if (questLabel && itemLabel) {
          msgText = `You need to complete ${questLabel} or carry a ${itemLabel}${tiaraName ? ` (or wear a ${tiaraName})` : ''} to enter.`;
        } else if (itemLabel) {
          msgText = tiaraName
            ? `You need a ${itemLabel} or ${tiaraName} to enter ${obj.name}.`
            : `You need a ${itemLabel} to use ${obj.name}.`;
        } else {
          msgText = `You must complete ${questLabel} before going this way.`;
        }
        this.addChat(player, msgText, 'game');
        return true;
      }
    }

    // Trapdoor Open / Climb-down (supports both downDest and portalDest!)
    if (tr.kind === 'trapdoor') {
      const st = this.getObjectState(obj.id);
      if (lowerAction === 'open' && st !== ObjectDeltaState.OPEN) {
        this.setObjectState(obj.id, ObjectDeltaState.OPEN, 500);
        this.playPlayerAnim(player, 'open_interact', 1);
        this.addChat(player, 'You open the trapdoor.', 'game');
        this.sendSfx(player, 'door_open');
        return true;
      }
      const rawDest = tr.downDest ?? tr.portalDest;
      if (rawDest) {
        if (st !== ObjectDeltaState.OPEN) {
          this.setObjectState(obj.id, ObjectDeltaState.OPEN, 500);
        }
        const safe = resolveSafeDest(rawDest);
        this.playPlayerAnim(player, 'climb_ladder', 2);
        this.sendSfx(player, 'ladder_climb');
        this.teleportPlayer(player, safe.plane, safe.x, safe.z, true);
        this.addChat(player, 'You climb down through the trapdoor.', 'game');
        return true;
      }
    }

    // Wilderness Ditch (Cross north into Wilderness or south to safety across z=WILDERNESS_DITCH_Z)
    if (tr.kind === 'wilderness_ditch') {
      const headingNorth = player.z > obj.z;
      const rawDest = headingNorth ? tr.upDest : tr.downDest;
      if (!rawDest) return false;
      const safe = resolveSafeDest(rawDest);
      this.playPlayerAnim(player, 'emote_jump', 2);
      this.sendSfx(player, 'door_open');
      this.teleportPlayer(player, safe.plane, safe.x, safe.z);
      if (headingNorth) {
        this.addChat(player, 'You leap across the Wilderness ditch.', 'game');
        this.addChat(
          player,
          'Warning: You have entered The Wilderness! Other players can attack you here.',
          'alert'
        );
      } else {
        this.addChat(player, 'You leap across the Wilderness ditch to safety.', 'game');
      }
      return true;
    }

    // Ship Charter (Port Sarim <-> Karamja <-> Crandor <-> Corsair Cove)
    if (tr.kind === 'ship_charter' && tr.portalDest) {
      const safe = resolveSafeDest(tr.portalDest);
      const destZone = getZoneAt(safe.x, safe.z);
      const cost = tr.tollCostGp ?? 0;
      if (cost > 0) {
        if (this.countItem(player, 'coins') < cost) {
          const captainName = obj.name.toLowerCase().includes('corsair')
            ? 'Captain Tock'
            : destZone.name.toLowerCase().includes('port sarim')
              ? 'Customs Officer'
              : 'Seaman Lorris';
          this.sendDialogue(player, {
            npcName: captainName,
            npcModelId: 'man',
            lines: [
              `The fare to ${destZone.name} is ${cost} gold coins.`,
              'Come back when you have enough coins to charter the ship!',
            ],
          });
          return true;
        }
        this.removeItem(player, 'coins', cost);
        this.sendSfx(player, 'coins');
      }
      this.playPlayerAnim(player, 'open_interact', 2);
      this.sendSfx(player, 'door_open');
      this.teleportPlayer(player, safe.plane, safe.x, safe.z, true);
      this.addChat(
        player,
        cost > 0
          ? `You pay ${cost} coins, board the ship, and sail across the sea to ${destZone.name}!`
          : `You board the ship and sail safely across the sea to ${destZone.name}.`,
        'game'
      );
      return true;
    }

    // Portal / Wilderness Lever / Essence Teleport / Mysterious Ruins <-> Runecrafting Altars
    if (tr.kind === 'portal' && tr.portalDest) {
      const safe = resolveSafeDest(tr.portalDest);
      const isLever = lowerAction === 'pull';
      this.playPlayerAnim(player, isLever ? 'open_interact' : 'teleport_cast', isLever ? 2 : 3);
      this.broadcastSfx(player.plane, player.x, player.z, isLever ? 'door_open' : 'teleport', 14);
      this.teleportPlayer(player, safe.plane, safe.x, safe.z, true);
      if (!isLever) {
        this.broadcastSfx(player.plane, player.x, player.z, 'teleport', 14);
      }
      this.addChat(
        player,
        lowerAction === 'pull'
          ? 'You pull the lever and feel yourself pulled through space!'
          : 'You step through the mystical portal.',
        'game'
      );
      return true;
    }

    // Middle Floor Staircase / Ladder: supports Climb-up, Climb-down, OR Climb chooser!
    if (tr.kind === 'stairs_both' || tr.kind === 'ladder_both') {
      if (lowerAction === 'climb-up' && tr.upDest) {
        this.executeClimb(player, obj, tr.upDest, 'up');
        return true;
      }
      if (lowerAction === 'climb-down' && tr.downDest) {
        this.executeClimb(player, obj, tr.downDest, 'down');
        return true;
      }
      const isLadder = tr.kind === 'ladder_both';
      const prompt: ClimbChoicePrompt = {
        objectId: obj.id,
        title: isLadder
          ? 'Would you like to climb up or down the ladder?'
          : 'Would you like to go up or down the stairs?',
        upLabel: isLadder ? 'Climb up the ladder' : 'Climb up the stairs',
        downLabel: isLadder ? 'Climb down the ladder' : 'Climb down the stairs',
      };
      player.activeClimbPrompt = prompt;
      this.sendJson(player, { t: 'climb_prompt', prompt });
      return true;
    }

    const upTarget = tr.upDest ?? tr.portalDest;
    if ((tr.kind === 'stairs_up' || tr.kind === 'ladder_up') && upTarget) {
      this.executeClimb(player, obj, upTarget, 'up');
      return true;
    }

    const downTarget = tr.downDest ?? tr.portalDest;
    if ((tr.kind === 'stairs_down' || tr.kind === 'ladder_down') && downTarget) {
      this.executeClimb(player, obj, downTarget, 'down');
      return true;
    }

    return false;
  }

  private handleClimbChoice(
    player: ServerPlayer,
    objectId: number,
    direction: 'up' | 'down'
  ): void {
    const prompt = player.activeClimbPrompt;
    player.activeClimbPrompt = null;
    this.sendJson(player, { t: 'climb_prompt', prompt: null });
    if (player.dead || player.activeTradeId) return;
    if (!prompt || prompt.objectId !== objectId) return;

    const obj = this.map.objectsById.get(objectId);
    const tr = obj?.transition;
    if (!obj || !tr || obj.plane !== player.plane) return;
    const maxReach = Math.max(obj.width, obj.depth) + 3;
    if (Math.max(Math.abs(obj.x - player.x), Math.abs(obj.z - player.z)) > maxReach) return;

    const dest = direction === 'up' ? tr.upDest : tr.downDest;
    if (!dest) return;
    this.executeClimb(player, obj, dest, direction);
  }

  private executeClimb(
    player: ServerPlayer,
    obj: WorldObjectDef,
    dest: { plane: Plane; x: number; z: number },
    dir: 'up' | 'down'
  ): void {
    const safe = isWalkableTile(this.map, dest.plane, dest.x, dest.z)
      ? dest
      : { plane: dest.plane, ...this.findNearestWalkable(dest.plane, dest.x, dest.z, 6) };
    this.playPlayerAnim(player, 'climb_ladder', 2);
    this.sendSfx(player, 'ladder_climb');
    this.teleportPlayer(player, safe.plane, safe.x, safe.z, true);
    if (player.tutorialStep < 25) {
      this.notifyTutorialEvent(player, { kind: 'ladder_used', objectId: obj.id });
    }
    const verb = obj.category === 'ladder' ? 'ladder' : 'stairs';
    this.addChat(player, `You climb ${dir} the ${verb}.`, 'game');
  }

  private pickupGroundItem(player: ServerPlayer, g: ServerGroundItem): void {
    if (player.dead || player.activeTradeId) return;
    if (g.ownerPlayerId !== null && g.ownerPlayerId !== player.id) return;
    const added = this.giveItem(player, g.itemId, g.qty, { noted: g.noted });
    if (added <= 0) {
      this.addChat(player, "You don't have enough inventory space.", 'game');
      return;
    }
    if (added >= g.qty) {
      this.removeGroundItem(g.id);
      if (g.worldSpawnId !== undefined) {
        const wsDef = this.worldSpawnsById.get(g.worldSpawnId);
        if (wsDef) {
          this.pendingWorldRespawns.push({
            worldSpawnId: wsDef.id,
            respawnAtTick: this.tick + wsDef.respawnTicks,
          });
        }
      }
    } else {
      g.qty -= added;
    }
    this.playPlayerAnim(player, 'open_interact', 1);
    this.sendSfx(player, 'pickup');
  }

  // ============================================================================
  // DIALOGUE, CHAT, FRIENDS, IGNORE & SLASH COMMANDS
  // ============================================================================

  sendDialogue(
    player: ServerPlayer,
    step: ActiveDialogueStep | null,
    queue: ActiveDialogueStep[] = []
  ): void {
    if (!step) {
      player.activeDialogue = null;
      this.sendJson(player, { t: 'dialogue', dialogue: null });
      return;
    }
    player.activeDialogue = { current: step, queue: [...queue] };
    this.sendJson(player, {
      t: 'dialogue',
      dialogue: {
        npcId: step.npcId,
        npcName: step.npcName,
        npcModelId: step.npcModelId,
        lines: step.lines,
        options: step.options,
        canContinue: !step.options || step.options.length === 0,
      },
    });
  }

  private advanceDialogue(player: ServerPlayer): void {
    const ctx = player.activeDialogue;
    if (!ctx) return;
    const prev = ctx.current;
    const next = ctx.queue.shift();
    if (next) {
      ctx.current = next;
      this.sendJson(player, {
        t: 'dialogue',
        dialogue: {
          npcId: next.npcId,
          npcName: next.npcName,
          npcModelId: next.npcModelId,
          lines: next.lines,
          options: next.options,
          canContinue: !next.options || next.options.length === 0,
        },
      });
    } else {
      player.activeDialogue = null;
      this.sendJson(player, { t: 'dialogue', dialogue: null });
    }
    prev.onContinue?.();
  }

  private selectDialogueOption(player: ServerPlayer, optionId: string): void {
    const ctx = player.activeDialogue;
    if (!ctx) return;
    const handler = ctx.current.onOption;
    player.activeDialogue = null;
    this.sendJson(player, { t: 'dialogue', dialogue: null });
    handler?.(optionId);
  }

  private dismissOpenModals(player: ServerPlayer): void {
    const hadAnchor =
      this.modalAnchorByPlayer.size > 0 && this.modalAnchorByPlayer.delete(player.id);
    const hadAny =
      hadAnchor ||
      player.bankOpen ||
      player.openShopId !== null ||
      player.geOpen ||
      player.activeDialogue !== null ||
      player.activeClimbPrompt !== null ||
      player.pendingMakeX !== null;
    if (!hadAny) return;

    const wasBankOpen = player.bankOpen;
    player.activeDialogue = null;
    player.activeClimbPrompt = null;
    player.pendingMakeX = null;
    if (player.bankOpen) {
      player.bankOpen = false;
      player.remoteBankAccess = false;
      this.sendJson(player, { t: 'bank_close' });
    }
    if (player.openShopId) {
      player.openShopId = null;
      this.sendJson(player, { t: 'shop_close' });
    }
    player.geOpen = false;
    this.sendJson(player, { t: 'modal_close' });
    if (wasBankOpen && player.tutorialStep < 25) {
      this.notifyTutorialEvent(player, { kind: 'bank_closed' });
    }
  }

  private closeModals(player: ServerPlayer): void {
    this.modalAnchorByPlayer.delete(player.id);
    const wasBankOpen = player.bankOpen;
    player.activeDialogue = null;
    player.activeClimbPrompt = null;
    player.pendingMakeX = null;
    if (player.bankOpen) {
      player.bankOpen = false;
      player.remoteBankAccess = false;
      this.sendJson(player, { t: 'bank_close' });
    }
    if (player.openShopId) {
      player.openShopId = null;
      this.sendJson(player, { t: 'shop_close' });
    }
    player.geOpen = false;
    this.sendJson(player, { t: 'modal_close' });
    if (wasBankOpen && player.tutorialStep < 25) {
      this.notifyTutorialEvent(player, { kind: 'bank_closed' });
    }
  }

  private handlePublicChat(player: ServerPlayer, rawText: string): void {
    if (typeof rawText !== 'string') return;
    const trimmed = rawText.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('::')) {
      this.handleSlashCommand(player, trimmed);
      return;
    }
    if (player.spectator) {
      this.addChat(
        player,
        'Spectator mode is read-only. Type ::spectate or click Exit Spectator to interact.',
        'game'
      );
      return;
    }

    if (player.mutedUntil && Date.now() < player.mutedUntil) {
      const minsLeft = Math.max(1, Math.ceil((player.mutedUntil - Date.now()) / 60_000));
      this.addChat(
        player,
        `You are muted and cannot chat for ${minsLeft} more minute${minsLeft === 1 ? '' : 's'}.`,
        'alert'
      );
      return;
    }

    if (!this.isAdminPlayer(player)) {
      if (this.chatMuted) {
        this.addChat(player, 'Global public chat is currently locked by an administrator.', 'alert');
        return;
      }
      if (this.chatSlowSeconds > 0) {
        const nowMs = Date.now();
        const prevMs = this.lastPublicChatMsByPlayer.get(player.id) ?? 0;
        const waitMs = this.chatSlowSeconds * 1000 - (nowMs - prevMs);
        if (waitMs > 0) {
          const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
          this.addChat(
            player,
            `Slowmode is active (${this.chatSlowSeconds}s). Please wait ${waitSec}s before chatting again.`,
            'alert'
          );
          return;
        }
        this.lastPublicChatMsByPlayer.set(player.id, nowMs);
      }
    }

    if (this.tick - player.lastPublicChatTick < PUBLIC_CHAT_COOLDOWN_TICKS) {
      return;
    }
    player.lastPublicChatTick = this.tick;

    const parsed = parseOsrsChatStyle(trimmed);
    if (!parsed.text) return;

    this.queueOverhead(
      {
        entityKind: 0,
        entityId: player.id,
        color: parsed.color,
        effect: parsed.effect,
        text: parsed.text,
      },
      player.plane,
      player.x,
      player.z
    );

    // O(1) sector-capped chat batching -> fanned out via single Bun server.publish() in Phase 8!
    const secKey = getSectorKey(player.plane, player.x, player.z);
    let bucket = this.tickSectorChats.get(secKey);
    if (!bucket) {
      bucket = [];
      this.tickSectorChats.set(secKey, bucket);
    }
    if (bucket.length < MAX_SECTOR_PUBLIC_CHATS) {
      bucket.push({
        channel: 'public',
        from: player.displayName,
        fromPlayerId: player.id,
        isAdmin: Boolean(player.isAdmin) || undefined,
        text: parsed.text,
        ts: Date.now(),
      });
    }
  }

  private handlePrivateMessage(player: ServerPlayer, toUsername: string, rawText: string): void {
    if (player.mutedUntil && Date.now() < player.mutedUntil) {
      const minsLeft = Math.max(1, Math.ceil((player.mutedUntil - Date.now()) / 60_000));
      this.addChat(
        player,
        `You are muted and cannot send private messages for ${minsLeft} more minute${minsLeft === 1 ? '' : 's'}.`,
        'alert'
      );
      return;
    }
    const lastPmTick = this.lastPmTickByPlayer.get(player.id) ?? -10;
    if (this.tick - lastPmTick < PUBLIC_CHAT_COOLDOWN_TICKS) return;
    this.lastPmTickByPlayer.set(player.id, this.tick);

    const text = (rawText ?? '').trim().slice(0, 120);
    if (!text) return;
    const target = this.getPlayerByUsername(toUsername);
    if (!target || target.isBot || (target.spectator && !this.isAdminPlayer(player))) {
      this.addChat(player, 'That player is currently offline.', 'game');
      return;
    }
    const senderLower = player.username.toLowerCase();
    if (target.ignores.some((ig) => ig.toLowerCase() === senderLower)) {
      this.addChat(player, 'That player is currently offline.', 'game');
      return;
    }
    this.addChat(player, text, 'private_out', target.displayName, target.id, Boolean(target.isAdmin));
    this.addChat(target, text, 'private_in', player.displayName, player.id, Boolean(player.isAdmin));
  }

  private handleFriendAdd(player: ServerPlayer, rawUsername: string): void {
    const name = (rawUsername ?? '').trim();
    if (!name || name.length > 16) return;
    if (name.toLowerCase() === player.username.toLowerCase()) return;
    if (player.friends.length >= 100) {
      this.addChat(player, 'Your friends list is full.', 'game');
      return;
    }
    if (!player.friends.some((f) => f.toLowerCase() === name.toLowerCase())) {
      const online = this.getPlayerByUsername(name);
      player.friends.push(online?.displayName ?? name);
      player.dirty = true;
    }
    this.sendFriends(player);
  }

  private handleFriendRemove(player: ServerPlayer, rawUsername: string): void {
    const lower = (rawUsername ?? '').trim().toLowerCase();
    player.friends = player.friends.filter((f) => f.toLowerCase() !== lower);
    player.dirty = true;
    this.sendFriends(player);
  }

  private handleIgnoreAdd(player: ServerPlayer, rawUsername: string): void {
    const name = (rawUsername ?? '').trim();
    if (!name || name.length > 16) return;
    if (name.toLowerCase() === player.username.toLowerCase()) return;
    if (player.ignores.length >= MAX_IGNORE_ENTRIES) {
      this.addChat(player, 'Your ignore list is full.', 'game');
      return;
    }
    if (!player.ignores.some((f) => f.toLowerCase() === name.toLowerCase())) {
      player.ignores.push(name);
      player.dirty = true;
    }
    this.sendFriends(player);
  }

  private handleIgnoreRemove(player: ServerPlayer, rawUsername: string): void {
    const lower = (rawUsername ?? '').trim().toLowerCase();
    player.ignores = player.ignores.filter((f) => f.toLowerCase() !== lower);
    player.dirty = true;
    this.sendFriends(player);
  }

  private notifyFriendsOfPresence(subject: ServerPlayer, online: boolean): void {
    const subjectLower = subject.username.toLowerCase();
    for (const p of this.players.values()) {
      if (p.isBot || p.id === subject.id) continue;
      if (subject.spectator && this.isAdminPlayer(p)) continue;
      if (p.friends.some((f) => f.toLowerCase() === subjectLower)) {
        this.sendFriends(p);
        this.addChat(
          p,
          `${subject.displayName} has logged ${online ? 'in' : 'out'}.`,
          'game'
        );
      }
    }
  }

  private isDryWalkableTile(plane: Plane, x: number, z: number): boolean {
    return isDryWalkableTileOnMap(this.map, plane, x, z);
  }

  private findNearestDryWalkable(
    plane: Plane,
    cx: number,
    cz: number,
    maxRadius = 128
  ): { plane: Plane; x: number; z: number } {
    return findNearestDryWalkableOnMap(this.map, plane, cx, cz, maxRadius);
  }

  private sendSpectatorState(player: ServerPlayer): void {
    this.sendJson(player, {
      t: 'spectator_state',
      spectator: Boolean(player.spectator),
      flyY: player.flyY ?? 0,
      flySpeed: player.flySpeed ?? SPECTATOR_DEFAULT_SPEED,
      plane: player.plane,
      x: player.x,
      z: player.z,
    });
  }

  setPlayerSpectator(
    player: ServerPlayer,
    enabled: boolean,
    landingHint?: { x?: number; z?: number; plane?: Plane }
  ): boolean {
    if (!this.isAdminPlayer(player)) return false;
    const currently = Boolean(player.spectator);
    if (currently === enabled) {
      this.sendSpectatorState(player);
      return true;
    }

    if (enabled) {
      if (player.activeTradeId) {
        this.systems.handleMessage(this, player, { t: 'trade_decline' });
      }
      this.clearPlayerActions(player, false);
      clearPlayerPath(player);
      this.clearLastPathKey(player.id);
      player.pendingTeleport = null;
      player.inCombatUntilTick = 0;
      player.activePrayers = [];
      player.specArmed = false;

      // Immediately drop ALL NPC aggro & player targeting pointing at this admin
      for (const npc of this.npcs.values()) {
        if (npc.combatTargetPlayerId === player.id) {
          npc.combatTargetPlayerId = null;
          npc.inCombatUntilTick = 0;
        }
      }
      for (const other of this.players.values()) {
        if (other.id === player.id) continue;
        if (other.followPlayerId === player.id) other.followPlayerId = null;
        if (other.combatTargetKind === 'player' && other.combatTargetId === player.id) {
          other.combatTargetKind = null;
          other.combatTargetId = null;
        }
        if (
          other.pendingInteraction?.kind === 'player' &&
          other.pendingInteraction.playerId === player.id
        ) {
          other.pendingInteraction = null;
        }
      }

      // Remove from spatial hash & tile occupancy -> 100% invisible & non-colliding!
      this.playerSpatial.remove(player.id);
      if (!player.dead) {
        this.playerOccupancy.decrement(player.plane, player.x, player.z);
      }

      player.spectator = true;
      player.flyY = 0;
      player.flySpeed = player.flySpeed ?? SPECTATOR_DEFAULT_SPEED;
      player.animId = 'idle';
      player.animUntilTick = 0;
      this.spectatorCount++;

      // Appear offline to non-admin friends immediately
      if (!player.ephemeral && !player.isBot) {
        this.notifyFriendsOfPresence(player, false);
      }

      this.sendPrayers(player);
      this.sendSpectatorState(player);
      this.sendFullSync(player);
      this.addChat(
        player,
        `Spectator mode ENABLED (Invisible · Noclip Fly · Fake Offline · Read-Only · Speed ${player.flySpeed}x). Type ::spectate to exit.`,
        'milestone'
      );
      return true;
    }

    // Exiting spectator: apply live client-flushed coordinates first, then drop straight down
    // onto the nearest dry walkable tile (radius 5 on upper floor -> drop to plane 0 radius 128)!
    if (landingHint) {
      if (typeof landingHint.x === 'number' && Number.isFinite(landingHint.x)) {
        player.x = Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(landingHint.x)));
      }
      if (typeof landingHint.z === 'number' && Number.isFinite(landingHint.z)) {
        player.z = Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(landingHint.z)));
      }
      if (landingHint.plane === 0 || landingHint.plane === 1 || landingHint.plane === 2) {
        player.plane = landingHint.plane;
      }
    }
    const prevPlane = player.plane;
    const safe = this.findNearestDryWalkable(player.plane, player.x, player.z, 128);
    const planeChanged = safe.plane !== prevPlane;
    player.spectator = false;
    player.flyY = 0;
    this.spectatorCount = Math.max(0, this.spectatorCount - 1);
    player.plane = safe.plane;
    player.x = safe.x;
    player.z = safe.z;
    player.prevX = safe.x;
    player.prevZ = safe.z;
    player.midX = safe.x;
    player.midZ = safe.z;
    player.ran = false;
    clearPlayerPath(player);
    this.clearLastPathKey(player.id);

    this.playerSpatial.insert(player);
    if (!player.dead) {
      this.playerOccupancy.increment(player.plane, player.x, player.z);
    }
    this.updatePlayerSector(player);
    if (planeChanged) {
      this.playersNeedingWorldDeltas.add(player.id);
    }
    this.markDirty(player, DirtyFlag.STATE);

    if (!player.ephemeral && !player.isBot) {
      this.notifyFriendsOfPresence(player, true);
    }

    this.sendSpectatorState(player);
    this.sendFullSync(player);
    this.addChat(
      player,
      `Spectator mode DISABLED. Safely landed at (${safe.x}, ${safe.z}, plane ${safe.plane}).`,
      'milestone'
    );
    return true;
  }

  private handleSpectatorMove(
    player: ServerPlayer,
    msg: { x: number; z: number; plane?: Plane; flyY?: number; facing?: number }
  ): void {
    if (!this.isAdminPlayer(player) || !player.spectator) return;

    const clampedX = Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(msg.x)));
    const clampedZ = Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(msg.z)));
    const nextPlane: Plane =
      msg.plane !== undefined ? (Math.max(0, Math.min(2, Math.floor(msg.plane))) as Plane) : player.plane;
    const nextFlyY =
      msg.flyY !== undefined
        ? Math.max(0, Math.min(SPECTATOR_MAX_FLY_Y, Math.round(msg.flyY * 100) / 100))
        : (player.flyY ?? 0);
    const planeChanged = nextPlane !== player.plane;

    player.prevX = player.x;
    player.prevZ = player.z;
    player.x = clampedX;
    player.z = clampedZ;
    player.midX = clampedX;
    player.midZ = clampedZ;
    player.plane = nextPlane;
    player.flyY = nextFlyY;
    player.ran = false;
    if (msg.facing !== undefined) {
      player.facing = ((Math.round(msg.facing) % 8) + 8) % 8;
    }

    // Keep spectating admin OUT of playerSpatial & playerOccupancy; only update their subscribed sector!
    this.updatePlayerSector(player);
    if (planeChanged) {
      this.playersNeedingWorldDeltas.add(player.id);
    }
  }

  private handleSpectatorSpeed(player: ServerPlayer, rawSpeed: number): void {
    if (!this.isAdminPlayer(player)) return;
    const clamped = Math.max(
      SPECTATOR_MIN_SPEED,
      Math.min(SPECTATOR_MAX_SPEED, Math.round(rawSpeed))
    );
    player.flySpeed = clamped;
    this.sendSpectatorState(player);
    this.addChat(player, `Spectator fly speed set to ${clamped}x.`, 'game');
  }

  private findNearestWalkable(plane: Plane, cx: number, cz: number, maxRadius = 12): { x: number; z: number } {
    const clampedX = Math.max(2, Math.min(WORLD_SIZE - 3, Math.floor(cx)));
    const clampedZ = Math.max(2, Math.min(WORLD_SIZE - 3, Math.floor(cz)));
    if (isWalkableTile(this.map, plane, clampedX, clampedZ)) {
      return { x: clampedX, z: clampedZ };
    }
    for (let r = 1; r <= maxRadius; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const tx = clampedX + dx;
          const tz = clampedZ + dz;
          if (isWalkableTile(this.map, plane, tx, tz)) {
            return { x: tx, z: tz };
          }
        }
      }
    }
    return { x: clampedX, z: clampedZ };
  }

  private isAdminPlayer(player: ServerPlayer): boolean {
    if (player.isAdmin) return true;
    // Allow ephemeral loadtest agents ONLY when OSRS_LOADTEST=1 is explicitly enabled on localhost
    if (process.env.OSRS_LOADTEST === '1' && player.ephemeral) return true;
    return false;
  }

  private getAdminTeleportSpots(): Record<string, { x: number; z: number; plane: Plane; label: string }> {
    const spots: Record<string, { x: number; z: number; plane: Plane; label: string }> = {
      lumbridge: { ...LUMBRIDGE_SPAWN, label: 'Lumbridge Courtyard' },
      lumb: { ...LUMBRIDGE_SPAWN, label: 'Lumbridge Courtyard' },
      varrock: { x: 448, z: 594, plane: 0, label: 'Varrock Square' },
      ge: { ...GRAND_EXCHANGE_SPAWN, label: 'Grand Exchange' },
      grand_exchange: { ...GRAND_EXCHANGE_SPAWN, label: 'Grand Exchange' },
      falador: { ...FALADOR_SPAWN, label: 'Falador Square' },
      fally: { ...FALADOR_SPAWN, label: 'Falador Square' },
      edgeville: { ...EDGEVILLE_SPAWN, label: 'Edgeville' },
      edge: { ...EDGEVILLE_SPAWN, label: 'Edgeville' },
      draynor: { ...DRAYNOR_SPAWN, label: 'Draynor Village' },
      alkharid: { ...AL_KHARID_SPAWN, label: 'Al Kharid' },
      al_kharid: { ...AL_KHARID_SPAWN, label: 'Al Kharid' },
      duel_arena: { ...AL_KHARID_PORTALS.duelArenaLobby, label: 'Al Kharid Duel Arena' },
      shantay: { ...AL_KHARID_PORTALS.shantayPassGate, label: 'Shantay Pass' },
      barbarian: { ...BARBARIAN_SPAWN, label: 'Barbarian Village' },
      barbarian_village: { ...BARBARIAN_SPAWN, label: 'Barbarian Village' },
      portsarim: { ...PORT_SARIM_DOCK, label: 'Port Sarim Docks' },
      port_sarim: { ...PORT_SARIM_DOCK, label: 'Port Sarim Docks' },
      karamja: { ...KARAMJA_DOCK, label: 'Karamja Island (Musa Point)' },
      crandor: { ...CRANDOR_DOCK, label: 'Crandor Island' },
      corsair: { ...CORSAIR_DOCK, label: 'Corsair Cove' },
      corsair_cove: { ...CORSAIR_DOCK, label: 'Corsair Cove' },
      burthorpe: { ...BURTHORPE_SPAWN, label: 'Burthorpe' },
      warriors_guild: { ...BARBARIAN_EDGEVILLE_ANCHORS.warriorsGuild, label: "Warriors' Guild" },
      warriors: { ...BARBARIAN_EDGEVILLE_ANCHORS.warriorsGuild, label: "Warriors' Guild" },
      taverley: { ...TAVERLEY_SPAWN, label: 'Taverley' },
      rimmington: { ...RIMMINGTON_SPAWN, label: 'Rimmington' },
      mudskipper: { ...ASGARNIA_SOUTH_ANCHORS.mudskipperPoint, label: 'Mudskipper Point' },
      crafting_guild: { ...ASGARNIA_SOUTH_ANCHORS.craftingGuild, label: 'Crafting Guild' },
      cooks_guild: { ...BARBARIAN_EDGEVILLE_ANCHORS.cooksGuild, label: "Cooks' Guild" },
      champions_guild: { ...LUMBRIDGE_ANCHORS.championsGuild, label: "Champions' Guild" },
      ice_mountain: { ...BARBARIAN_EDGEVILLE_ANCHORS.iceMountainOracle, label: 'Ice Mountain' },
      monastery: { ...BARBARIAN_EDGEVILLE_ANCHORS.edgevilleMonastery, label: 'Edgeville Monastery' },
      falador_park: { ...FALADOR_ANCHORS.faladorParkCenter, label: 'Falador Park' },
      digsite: { ...VARROCK_ANCHORS.digsiteCenter, label: 'Varrock Digsite' },
      wilderness: { x: EDGEVILLE_SPAWN.x, z: WILDERNESS_DITCH_Z - 3, plane: 0, label: 'The Wilderness (Level 1)' },
      wildy: { x: EDGEVILLE_SPAWN.x, z: WILDERNESS_DITCH_Z - 3, plane: 0, label: 'The Wilderness (Level 1)' },
      lava_maze: { ...WILDERNESS_PORTALS.lavaMazeCenter, label: 'Wilderness Lava Maze' },
      red_dragon_isle: { ...WILDERNESS_PORTALS.redDragonIsleBridge, label: 'Red Dragon Isle' },
      mage_bank: { ...WILDERNESS_PORTALS.mageBank, label: 'Mage Arena Bank' },
      daemonheim: { ...WILDERNESS_PORTALS.daemonheimBank, label: 'Daemonheim' },
      wizards_tower: { ...DRAYNOR_ANCHORS.wizardsTowerEntrance, label: "Wizards' Tower" },
      draynor_manor: { ...DRAYNOR_ANCHORS.manorFrontGate, label: 'Draynor Manor' },
      stronghold: { ...DUNGEON_PORTALS.strongholdF1.entry, label: 'Stronghold of Security (Floor 1)' },
      edgeville_dungeon: { ...DUNGEON_PORTALS.edgevilleDungeon.entry, label: 'Edgeville Dungeon' },
      obor: { ...DUNGEON_PORTALS.edgevilleDungeon.oborLairEntry, label: "Obor's Lair" },
      varrock_sewers: { ...DUNGEON_PORTALS.varrockSewers.entry, label: 'Varrock Sewers' },
      bryophyta: { ...DUNGEON_PORTALS.varrockSewers.bryophytaLairEntry, label: "Bryophyta's Lair" },
      dwarven_mine: { ...DUNGEON_PORTALS.dwarvenMine.entryIceMountain, label: 'Dwarven Mine' },
      asgarnian_ice: { ...DUNGEON_PORTALS.asgarnianIceDungeon.entry, label: 'Asgarnian Ice Dungeon' },
      karamja_volcano: { ...DUNGEON_PORTALS.karamjaVolcano.entry, label: 'Karamja Volcano Dungeon' },
      crandor_cavern: { ...DUNGEON_PORTALS.crandorCavern.entry, label: 'Crandor Cavern' },
      elvarg: { ...DUNGEON_PORTALS.crandorCavern.elvargLairEntry, label: "Elvarg's Lair" },
      corsair_dungeon: { ...DUNGEON_PORTALS.corsairDungeon.entry, label: 'Corsair Cove Dungeon' },
      camdozaal: { ...DUNGEON_PORTALS.camdozaal.entry, label: 'Ruins of Camdozaal' },
      essence_mine: { ...DUNGEON_PORTALS.runeEssenceMine.entry, label: 'Rune Essence Mine' },
      air_altar: { ...ALTAR_PORTALS.air.entry, label: 'Air Altar' },
      mind_altar: { ...ALTAR_PORTALS.mind.entry, label: 'Mind Altar' },
      water_altar: { ...ALTAR_PORTALS.water.entry, label: 'Water Altar' },
      earth_altar: { ...ALTAR_PORTALS.earth.entry, label: 'Earth Altar' },
      fire_altar: { ...ALTAR_PORTALS.fire.entry, label: 'Fire Altar' },
      body_altar: { ...ALTAR_PORTALS.body.entry, label: 'Body Altar' },
      tutorial: { ...TUTORIAL_SPAWN, label: 'Tutorial Island' },
      death: { ...LUMBRIDGE_ANCHORS.deathNpc, label: "Death's Domain (Lumbridge Graveyard)" },
      deaths_office: { ...LUMBRIDGE_ANCHORS.deathNpc, label: "Death's Domain (Lumbridge Graveyard)" },
      graveyard: { ...LUMBRIDGE_ANCHORS.deathNpc, label: 'Lumbridge Church Graveyard' },
    };
    const bonusPortals = DUNGEON_PORTALS as Record<
      string,
      { entry?: { x: number; z: number; plane: Plane } } | undefined
    >;
    if (bonusPortals.kbdLair?.entry) spots.kbd = { ...bonusPortals.kbdLair.entry, label: 'King Black Dragon Lair' };
    if (bonusPortals.giantMoleLair?.entry) {
      spots.giant_mole = { ...bonusPortals.giantMoleLair.entry, label: 'Giant Mole Lair' };
      spots.mole = { ...bonusPortals.giantMoleLair.entry, label: 'Giant Mole Lair' };
    }
    if (bonusPortals.taverleyDungeon?.entry) spots.taverley_dungeon = { ...bonusPortals.taverleyDungeon.entry, label: 'Taverley Dungeon' };
    if (bonusPortals.barrowsCrypt?.entry) spots.barrows = { ...bonusPortals.barrowsCrypt.entry, label: 'Barrows Crypt' };
    if (bonusPortals.zanarisGlade?.entry) spots.zanaris = { ...bonusPortals.zanarisGlade.entry, label: 'Zanaris Glade' };
    if (bonusPortals.tzhaarFightCave?.entry) {
      spots.jad = { ...bonusPortals.tzhaarFightCave.entry, label: 'TzHaar Fight Cave' };
      spots.fight_cave = { ...bonusPortals.tzhaarFightCave.entry, label: 'TzHaar Fight Cave' };
      spots.tzhaar = { ...bonusPortals.tzhaarFightCave.entry, label: 'TzHaar Fight Cave' };
    }
    if (bonusPortals.godWarsDungeon?.entry) {
      spots.graardor = { ...bonusPortals.godWarsDungeon.entry, label: 'God Wars Dungeon (Bandos)' };
      spots.godwars = { ...bonusPortals.godWarsDungeon.entry, label: 'God Wars Dungeon (Bandos)' };
      spots.gwd = { ...bonusPortals.godWarsDungeon.entry, label: 'God Wars Dungeon (Bandos)' };
    }
    if (bonusPortals.slayerTower?.entry) {
      spots.slayer_tower = { ...bonusPortals.slayerTower.entry, label: 'Morytania Slayer Tower' };
      spots.slayer = { ...bonusPortals.slayerTower.entry, label: 'Morytania Slayer Tower' };
    }
    if (bonusPortals.lumbridgeSwampCaves?.entry) spots.lumbridge_swamp_caves = { ...bonusPortals.lumbridgeSwampCaves.entry, label: 'Lumbridge Swamp Caves' };
    if (bonusPortals.draynorSewers?.entry) {
      spots.draynor_sewers = { ...bonusPortals.draynorSewers.entry, label: 'Draynor Sewers' };
      spots.draynor_sewer = { ...bonusPortals.draynorSewers.entry, label: 'Draynor Sewers' };
    }
    if (bonusPortals.melzarsMazeBasement?.entry) spots.melzars_basement = { ...bonusPortals.melzarsMazeBasement.entry, label: "Melzar's Maze Basement" };
    if (bonusPortals.mageBankCavern?.entry) spots.mage_bank_cavern = { ...bonusPortals.mageBankCavern.entry, label: 'Mage Bank Cavern' };
    return spots;
  }

  broadcastAnnouncement(text: string, adminName?: string): void {
    const cleanText = text.replace(CONTROL_CHARS_RE, '').trim().slice(0, 240);
    if (!cleanText) return;
    const ts = Date.now();
    const formatted = `[Server Announcement] ${cleanText}`;
    for (const p of this.players.values()) {
      if (p.isBot || !p.ws) continue;
      this.sendJson(p, {
        t: 'chat',
        msg: {
          channel: 'alert',
          from: adminName ?? 'Server',
          isAdmin: true,
          text: formatted,
          ts,
        },
      });
    }
  }

  private applySetPlayerLevel(target: ServerPlayer, skillId: SkillId, rawLevel: number): number {
    const level = Math.max(1, Math.min(99, Math.floor(rawLevel)));
    const s = target.skills[skillId];
    s.level = level;
    s.boostedLevel = level;
    s.xpTenths = xpForLevel(level) * 10;
    target.combatLevel = combatLevel(target.skills);
    target.totalLevel = totalLevel(target.skills);
    if (skillId === 'hitpoints') target.currentHp = level;
    if (skillId === 'prayer') target.currentPrayer = level;
    this.sendSkills(target);
    this.sendPrayers(target);
    this.savePlayerDirty(target, true);
    return level;
  }

  private applyHealPlayer(target: ServerPlayer): void {
    for (const sid of SKILL_IDS) {
      const s = target.skills[sid];
      if (s.boostedLevel < s.level) s.boostedLevel = s.level;
    }
    target.currentHp = target.skills.hitpoints.level;
    target.skills.hitpoints.boostedLevel = target.currentHp;
    target.currentPrayer = target.skills.prayer.level;
    target.skills.prayer.boostedLevel = target.currentPrayer;
    target.runEnergy = 10_000;
    target.specialEnergy = 100;
    target.stunUntilTick = 0;
    target.bindUntilTick = 0;
    target.teleblockedUntilTick = 0;
    this.sendSkills(target);
    this.sendPrayers(target);
    this.savePlayerDirty(target, true);
  }

  private applyMaxPlayer(target: ServerPlayer): void {
    for (const sid of SKILL_IDS) {
      const s = target.skills[sid];
      s.level = 99;
      s.boostedLevel = 99;
      s.xpTenths = xpForLevel(99) * 10;
    }
    target.combatLevel = combatLevel(target.skills);
    target.totalLevel = totalLevel(target.skills);
    this.applyHealPlayer(target);
    this.sendFullSync(target);
  }

  private resolveAdminTargetOnline(username?: string): ServerPlayer | null {
    const name = (username ?? '').trim();
    if (!name) return null;
    const found = this.getPlayerByUsername(name);
    if (!found || found.isBot) return null;
    return found;
  }

  isMaintenanceMode(): boolean {
    return this.maintenanceMode;
  }

  getMaintenanceReason(): string {
    return this.maintenanceReason;
  }

  getAdminAuditLog(filter = '', limit = 100): { ok: true; logs: AdminAuditLogRow[] } {
    return {
      ok: true,
      logs: this.db.queryAdminAuditLog(filter, limit),
    };
  }

  getAdminAccountsList(query = '', limit = 50): {
    ok: true;
    accounts: Array<{
      id: number;
      username: string;
      displayName: string;
      isAdmin: boolean;
      banned: boolean;
      bannedUntil: number;
      mutedUntil: number;
      online: boolean;
      combatLevel: number;
      totalLevel: number;
      zone: string;
    }>;
  } {
    const rows = this.db.searchAccounts(query, limit);
    const out = rows.map((acc) => {
      const online = this.playersByAccountId.get(acc.id);
      if (online) {
        return {
          id: acc.id,
          username: acc.username,
          displayName: online.displayName,
          isAdmin: acc.is_admin === 1 || Boolean(online.isAdmin),
          banned: acc.banned === 1,
          bannedUntil: acc.banned_until ?? 0,
          mutedUntil: online.mutedUntil ?? acc.muted_until ?? 0,
          online: true,
          combatLevel: online.combatLevel,
          totalLevel: online.totalLevel,
          zone: getZoneAt(online.x, online.z).name,
        };
      }
      const rec = this.db.loadPlayer(acc.id);
      const skills = rec?.skills ?? createInitialSkills();
      return {
        id: acc.id,
        username: acc.username,
        displayName: acc.display_name,
        isAdmin: acc.is_admin === 1,
        banned: acc.banned === 1,
        bannedUntil: acc.banned_until ?? 0,
        mutedUntil: acc.muted_until ?? 0,
        online: false,
        combatLevel: combatLevel(skills),
        totalLevel: totalLevel(skills),
        zone: rec ? getZoneAt(rec.x, rec.z).name : 'Unknown',
      };
    });
    out.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return a.id - b.id;
    });
    return { ok: true, accounts: out };
  }

  getAdminPlayerStorage(
    targetUsername: string | null | undefined,
    fallbackAccountId: number
  ):
    | { ok: false; error: string }
    | {
        ok: true;
        storage: {
          username: string;
          accountId: number;
          online: boolean;
          isAdmin: boolean;
          godMode: boolean;
          spectator: boolean;
          frozen: boolean;
          jailed: boolean;
          banned: boolean;
          banReason: string | null;
          bannedUntil: number;
          mutedUntil: number;
          createdAt: number;
          email: string | null;
          twoFactorEnabled: boolean;
          plane: number;
          x: number;
          z: number;
          zone: string;
          combatLevel: number;
          totalLevel: number;
          hp: number;
          maxHp: number;
          inventory: Array<ItemStack | null>;
          bank: Array<{ itemId: string; qty: number; tab?: number }>;
          equipment: Record<string, ItemStack | null>;
          skills: Record<string, { level: number; xpTenths: number }>;
          quests: Record<string, number>;
          questsCompleted: number;
          totalQuests: number;
          tutorialStep: number;
          coinsTotal: number;
        };
      } {
    const cleaned = (targetUsername ?? '').trim();
    const acc = cleaned
      ? this.db.getAccountByUsername(cleaned)
      : this.db.getAccountById(fallbackAccountId);
    if (!acc) {
      return { ok: false, error: cleaned ? `Account "${cleaned}" not found.` : 'Account not found.' };
    }

    const online = this.playersByAccountId.get(acc.id) ?? null;
    const rec = online ? null : this.db.loadPlayer(acc.id);
    if (!online && !rec) {
      return { ok: false, error: 'Account player state not found.' };
    }

    const invSource = online ? online.inventory : rec!.inventory;
    const inventory: Array<ItemStack | null> = new Array(INVENTORY_SIZE).fill(null);
    let coinsTotal = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const s = invSource[i];
      if (s && s.qty > 0) {
        inventory[i] = { itemId: s.itemId, qty: s.qty, ...(s.noted ? { noted: true } : {}) };
        if (s.itemId === 'coins') coinsTotal += s.qty;
      }
    }

    const bankSource = online ? online.bank.items : rec!.bank.items;
    const bank: Array<{ itemId: string; qty: number; tab?: number }> = [];
    for (const b of bankSource) {
      if (b && b.qty > 0) {
        bank.push({ itemId: b.itemId, qty: b.qty, tab: b.tab ?? 0 });
        if (b.itemId === 'coins') coinsTotal += b.qty;
      }
    }

    const equipSource = online ? online.equipment : rec!.equipment;
    const equipment: Record<string, ItemStack | null> = {};
    for (const slot of EQUIPMENT_SLOTS) {
      const eq = equipSource[slot];
      equipment[slot] = eq && eq.qty > 0 ? { itemId: eq.itemId, qty: eq.qty } : null;
    }

    const skillsSource = online ? online.skills : rec!.skills;
    const skills: Record<string, { level: number; xpTenths: number }> = {};
    for (const sid of SKILL_IDS) {
      const st = skillsSource[sid];
      skills[sid] = {
        level: st?.level ?? (sid === 'hitpoints' ? 10 : 1),
        xpTenths: st?.xpTenths ?? 0,
      };
    }

    const questsSource = online ? online.quests : rec!.quests;
    const quests: Record<string, number> = {};
    let questsCompleted = 0;
    for (const q of QUESTS) {
      const stage = questsSource[q.id] ?? 0;
      quests[q.id] = stage;
      if (stage >= q.completeStage) questsCompleted++;
    }

    const px = online ? online.x : rec!.x;
    const pz = online ? online.z : rec!.z;
    const plane = online ? online.plane : rec!.plane;
    const hp = online ? online.currentHp : rec!.currentHp;
    const maxHp = skillsSource.hitpoints?.level ?? 10;

    return {
      ok: true,
      storage: {
        username: acc.username,
        accountId: acc.id,
        online: Boolean(online),
        isAdmin: acc.is_admin === 1 || Boolean(online?.isAdmin),
        godMode: Boolean(online?.godMode),
        spectator: Boolean(online?.spectator),
        frozen: Boolean(online?.frozen),
        jailed: Boolean(online?.jailed),
        banned: acc.banned === 1,
        banReason: acc.ban_reason ?? null,
        bannedUntil: acc.banned_until ?? 0,
        mutedUntil: online?.mutedUntil ?? acc.muted_until ?? 0,
        createdAt: acc.created_at ?? 0,
        email: acc.email ?? null,
        twoFactorEnabled: acc.totp_enabled === 1,
        plane,
        x: px,
        z: pz,
        zone: getZoneAt(px, pz).name,
        combatLevel: online ? online.combatLevel : combatLevel(skillsSource),
        totalLevel: online ? online.totalLevel : totalLevel(skillsSource),
        hp,
        maxHp,
        inventory,
        bank,
        equipment,
        skills,
        quests,
        questsCompleted,
        totalQuests: QUESTS.length,
        tutorialStep: online ? online.tutorialStep : rec!.tutorialStep,
        coinsTotal,
      },
    };
  }

  getAdminOverview() {
    const m = this.getMetrics();
    const onlinePlayers: Array<{
      id: number;
      username: string;
      plane: Plane;
      x: number;
      z: number;
      combatLevel: number;
      hp: number;
      maxHp: number;
      zone: string;
      isAdmin: boolean;
      mutedUntil: number;
      godMode: boolean;
      spectator: boolean;
      frozen: boolean;
      jailed: boolean;
    }> = [];
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      onlinePlayers.push({
        id: p.id,
        username: p.displayName,
        plane: p.plane,
        x: p.x,
        z: p.z,
        combatLevel: p.combatLevel,
        hp: p.currentHp,
        maxHp: p.skills.hitpoints.level,
        zone: getZoneAt(p.x, p.z).name,
        isAdmin: Boolean(p.isAdmin),
        mutedUntil: p.mutedUntil ?? 0,
        godMode: Boolean(p.godMode),
        spectator: Boolean(p.spectator),
        frozen: Boolean(p.frozen),
        jailed: Boolean(p.jailed),
      });
    }
    onlinePlayers.sort((a, b) => a.username.localeCompare(b.username));
    return {
      ok: true,
      onlinePlayers,
      stats: {
        online: this.getHumanCount(),
        visibleOnline: m.humanCount,
        spectators: this.spectatorCount,
        totalAccounts: this.db.getTotalAccountCount(),
        avgTickMs: m.avgTickMs,
        p99TickMs: m.p99TickMs,
        memoryRssMb: m.memoryRssMb,
        uptimeSec: m.uptimeSec,
      },
      serverControls: {
        xpRate: this.xpRate,
        maintenanceMode: this.maintenanceMode,
        maintenanceReason: this.maintenanceReason,
        chatMuted: this.chatMuted,
        chatSlowSeconds: this.chatSlowSeconds,
      },
      activeEvents: [...this.activeEvents],
    };
  }

  getActiveBonusMultiplier(
    kind: 'xp_boost' | 'drop_rate' | 'gold_boost',
    skill?: SkillId
  ): number {
    const now = Date.now();
    let best = kind === 'xp_boost' ? this.xpRate : 1;
    for (let i = 0; i < this.activeEvents.length; i++) {
      const ev = this.activeEvents[i];
      if (ev.kind !== kind) continue;
      if (ev.endsAt > 0 && now >= ev.endsAt) continue;
      if (kind === 'xp_boost' && ev.skill && ev.skill !== 'all' && skill && ev.skill !== skill) {
        continue;
      }
      if (ev.multiplier > best) best = ev.multiplier;
    }
    return best;
  }

  private broadcastEventsSync(): void {
    const payload = JSON.stringify({
      t: 'admin_fx',
      kind: 'events_sync',
      events: this.activeEvents,
    });
    for (const p of this.players.values()) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1) continue;
      this.sendSerialized(p, payload);
    }
  }

  private checkExpiredBonusEvents(): void {
    const now = Date.now();
    let changed = false;
    for (let i = this.activeEvents.length - 1; i >= 0; i--) {
      const ev = this.activeEvents[i];
      if (ev.endsAt > 0 && now >= ev.endsAt) {
        this.activeEvents.splice(i, 1);
        this.broadcastGlobal(`[Server Event] ${ev.label} has ended!`, 'milestone');
        changed = true;
      }
    }
    if (changed) {
      this.broadcastEventsSync();
    }
  }

  private resolveAdminSubject(
    targetName: string,
    actorAccountId: number,
    actorOnline: ServerPlayer | null
  ): { online: ServerPlayer | null; account: AccountRow | null } {
    if (targetName) {
      const online = this.resolveAdminTargetOnline(targetName);
      const account = online
        ? (online.accountId > 0 ? this.db.getAccountById(online.accountId) : null)
        : this.db.getAccountByUsername(targetName);
      return { online, account };
    }
    const account = actorAccountId > 0 ? this.db.getAccountById(actorAccountId) : null;
    return { online: actorOnline, account };
  }

  private depositRawIntoBankState(bank: BankTabState, itemId: string, qty: number): number {
    const safeQty = Math.max(1, Math.min(2_000_000_000, Math.floor(qty)));
    const existing = bank.items.find((b) => b.itemId === itemId);
    if (existing) {
      const headroom = 2_147_483_647 - existing.qty;
      if (headroom <= 0) return 0;
      const added = Math.min(safeQty, headroom);
      existing.qty += added;
      return added;
    }
    if (bank.items.length >= BANK_SIZE) return 0;
    bank.items.push({ itemId, qty: safeQty, tab: 0 });
    return safeQty;
  }

  private sweepTemporaryNpcs(): number {
    const tempIds: number[] = [];
    for (const npc of this.npcs.values()) {
      if (npc.temporary) tempIds.push(npc.id);
    }
    if (tempIds.length === 0) return 0;
    const tempSet = new Set(tempIds);
    for (const p of this.players.values()) {
      if (p.combatTargetKind === 'npc' && p.combatTargetId !== null && tempSet.has(p.combatTargetId)) {
        p.combatTargetKind = null;
        p.combatTargetId = null;
      }
      if (p.pendingInteraction?.kind === 'npc' && tempSet.has(p.pendingInteraction.npcId)) {
        p.pendingInteraction = null;
      }
    }
    for (const id of tempIds) {
      this.removeNpc(id);
    }
    return tempIds.length;
  }

  private sweepLooseGroundItems(center?: {
    plane: Plane;
    x: number;
    z: number;
    radius: number;
  }): number {
    const toRemove: number[] = [];
    for (const g of this.groundItems.values()) {
      if (g.worldSpawnId !== undefined) continue; // Keep permanent world spawns intact!
      if (center) {
        if (
          g.plane !== center.plane ||
          Math.max(Math.abs(g.x - center.x), Math.abs(g.z - center.z)) > center.radius
        ) {
          continue;
        }
      }
      toRemove.push(g.id);
    }
    for (const id of toRemove) {
      this.removeGroundItem(id);
    }
    return toRemove.length;
  }

  private broadcastAdminFx(
    kind: 'clear_chat' | 'title_banner',
    title?: string,
    subtitle?: string
  ): void {
    const payload = JSON.stringify({
      t: 'admin_fx',
      kind,
      ...(title !== undefined ? { title } : {}),
      ...(subtitle !== undefined ? { subtitle } : {}),
    });
    for (const p of this.players.values()) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1) continue;
      this.sendSerialized(p, payload);
    }
  }

  executeAdminAction(
    actorAccountId: number,
    req: AdminActionRequest,
    actorPlayerOverride?: ServerPlayer
  ): AdminActionResult {
    const actorAcc = actorAccountId > 0 ? this.db.getAccountById(actorAccountId) : null;
    const actorOnline = actorPlayerOverride ?? this.playersByAccountId.get(actorAccountId) ?? null;
    const isActorAdmin =
      Boolean(actorAcc?.is_admin) ||
      Boolean(actorOnline?.isAdmin) ||
      Boolean(actorOnline && process.env.OSRS_LOADTEST === '1' && actorOnline.ephemeral);
    if (!isActorAdmin) {
      return { ok: false, message: 'Forbidden', error: 'Administrator privileges required.' };
    }
    const actorName = actorOnline?.displayName ?? actorAcc?.display_name ?? 'Admin';
    const actorUsername = actorAcc?.username ?? actorOnline?.username ?? actorName;
    const res = this.runAdminAction(actorAccountId, actorAcc, actorOnline, actorName, req);
    if (res.ok) {
      try {
        this.db.insertAdminAuditLog(
          actorUsername,
          req.action,
          (req.target ?? '').trim(),
          res.message
        );
      } catch {
        // non-fatal audit write guard
      }
    }
    return res;
  }

  private runAdminAction(
    actorAccountId: number,
    _actorAcc: AccountRow | null,
    actorOnline: ServerPlayer | null,
    actorName: string,
    req: AdminActionRequest
  ): AdminActionResult {
    const action = req.action;
    const targetName = (req.target ?? '').trim();
    const valueStr = (req.value ?? '').trim();
    const reasonStr = (req.reason ?? '').replace(CONTROL_CHARS_RE, '').trim().slice(0, 160);

    switch (action) {
      case 'announce': {
        const msg = valueStr || reasonStr;
        if (!msg) return { ok: false, message: 'Message required.', error: 'Message required.' };
        this.broadcastAnnouncement(msg, actorName);
        return { ok: true, message: `Broadcasted announcement: "${msg}"` };
      }

      case 'kick': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        if (target.accountId === actorAccountId) {
          return { ok: false, message: 'You cannot kick yourself.', error: 'Cannot kick yourself.' };
        }
        const kickMsg = reasonStr ? `You have been kicked by an administrator. Reason: ${reasonStr}` : 'You have been kicked by an administrator.';
        this.addChat(target, kickMsg, 'alert');
        const ws = target.ws;
        this.disconnectPlayer(target.id);
        try {
          ws?.close(4001, reasonStr || 'Kicked by administrator');
        } catch {
          // ignore
        }
        return { ok: true, message: `Kicked ${target.displayName}${reasonStr ? ` (${reasonStr})` : ''}.` };
      }

      case 'mute': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        if (acc.id === actorAccountId) return { ok: false, message: 'You cannot mute yourself.', error: 'Cannot mute yourself.' };
        const rawMins = Number(req.qty ?? (valueStr || 15));
        const mins = Number.isFinite(rawMins) ? Math.max(1, Math.min(43_200, Math.floor(rawMins))) : 15;
        const mutedUntil = Date.now() + mins * 60_000;
        this.db.setAccountMutedUntil(acc.id, mutedUntil);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          online.mutedUntil = mutedUntil;
          this.addChat(online, `You have been muted for ${mins} minute${mins === 1 ? '' : 's'} by an administrator.`, 'alert');
        }
        return { ok: true, message: `Muted ${acc.display_name} for ${mins} minute${mins === 1 ? '' : 's'}.` };
      }

      case 'unmute': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        this.db.setAccountMutedUntil(acc.id, 0);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          online.mutedUntil = 0;
          this.addChat(online, 'Your chat mute has been lifted by an administrator.', 'milestone');
        }
        return { ok: true, message: `Unmuted ${acc.display_name}.` };
      }

      case 'ban': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        if (acc.id === actorAccountId) return { ok: false, message: 'You cannot ban yourself.', error: 'Cannot ban yourself.' };
        this.db.setAccountBan(acc.id, true, reasonStr || 'Banned by administrator');
        this.revokeAccountSessionsFn?.(acc.id);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          this.addChat(
            online,
            `Your account has been banned.${reasonStr ? ` Reason: ${reasonStr}` : ''}`,
            'alert'
          );
          const ws = online.ws;
          this.disconnectPlayer(online.id);
          try {
            ws?.close(4003, reasonStr || 'Banned');
          } catch {
            // ignore
          }
        }
        return { ok: true, message: `Banned ${acc.display_name}${reasonStr ? ` (${reasonStr})` : ''}.` };
      }

      case 'unban': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        this.db.setAccountBan(acc.id, false, null);
        return { ok: true, message: `Unbanned ${acc.display_name}.` };
      }

      case 'teleto': {
        if (!actorOnline) return { ok: false, message: 'You must be logged into the game world to teleport.', error: 'Actor not in-game.' };
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        const dest = actorOnline.spectator
          ? { x: target.x, z: target.z }
          : this.findNearestWalkable(target.plane, target.x, target.z, 8);
        if (!actorOnline.spectator) {
          this.playPlayerAnim(actorOnline, 'teleport_cast', 3);
          this.broadcastSfx(actorOnline.plane, actorOnline.x, actorOnline.z, 'teleport', 14);
        }
        this.teleportPlayer(actorOnline, target.plane, dest.x, dest.z);
        if (!actorOnline.spectator) {
          this.broadcastSfx(actorOnline.plane, actorOnline.x, actorOnline.z, 'teleport', 14);
        }
        return { ok: true, message: `Teleported to ${target.displayName} (${dest.x}, ${dest.z}, plane ${target.plane}).` };
      }

      case 'teletome': {
        if (!actorOnline) return { ok: false, message: 'You must be logged into the game world to summon players.', error: 'Actor not in-game.' };
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        const safe = this.findNearestWalkable(actorOnline.plane, actorOnline.x, actorOnline.z, 8);
        this.playPlayerAnim(target, 'teleport_cast', 3);
        this.teleportPlayer(target, actorOnline.plane, safe.x, safe.z);
        this.broadcastSfx(target.plane, target.x, target.z, 'teleport', 14);
        this.addChat(target, `You have been summoned by ${actorName}.`, 'game');
        return { ok: true, message: `Summoned ${target.displayName} to (${safe.x}, ${safe.z}, plane ${actorOnline.plane}).` };
      }

      case 'tp': {
        const subject = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!subject) return { ok: false, message: 'Target player is not online.', error: 'Player not online.' };
        const tokens = valueStr.split(/[\s,]+/).filter(Boolean);
        const key = (tokens[0] ?? '').toLowerCase();
        const spots = this.getAdminTeleportSpots();
        const named = spots[key];
        if (named) {
          const safe = subject.spectator
            ? { x: named.x, z: named.z }
            : this.findNearestWalkable(named.plane, named.x, named.z, 16);
          if (!subject.spectator) {
            this.playPlayerAnim(subject, 'teleport_cast', 3);
            this.broadcastSfx(subject.plane, subject.x, subject.z, 'teleport', 14);
          }
          this.teleportPlayer(subject, named.plane, safe.x, safe.z);
          if (!subject.spectator) {
            this.broadcastSfx(subject.plane, subject.x, subject.z, 'teleport', 14);
          }
          return { ok: true, message: `Teleported ${subject.displayName} to ${named.label} (${safe.x}, ${safe.z}, plane ${named.plane}).` };
        }
        const tx = Number(tokens[0]);
        const tz = Number(tokens[1]);
        const tpPlane = Math.max(0, Math.min(2, Number(tokens[2] ?? subject.plane) || 0)) as Plane;
        if (!Number.isNaN(tx) && !Number.isNaN(tz) && tx >= 0 && tx < WORLD_SIZE && tz >= 0 && tz < WORLD_SIZE) {
          const safe = subject.spectator
            ? { x: Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(tx))), z: Math.max(1, Math.min(WORLD_SIZE - 2, Math.round(tz))) }
            : this.findNearestWalkable(tpPlane, tx, tz, 12);
          if (!subject.spectator) {
            this.playPlayerAnim(subject, 'teleport_cast', 3);
            this.broadcastSfx(subject.plane, subject.x, subject.z, 'teleport', 14);
          }
          this.teleportPlayer(subject, tpPlane, safe.x, safe.z);
          if (!subject.spectator) {
            this.broadcastSfx(subject.plane, subject.x, subject.z, 'teleport', 14);
          }
          return { ok: true, message: `Teleported ${subject.displayName} to (${safe.x}, ${safe.z}, plane ${tpPlane}).` };
        }
        return { ok: false, message: `Unknown destination "${valueStr}".`, error: 'Unknown destination.' };
      }

      case 'give': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const rawId = valueStr.toLowerCase();
        const def = ITEMS_BY_ID[rawId];
        if (!def) return { ok: false, message: `Unknown item "${rawId}".`, error: 'Unknown item.' };
        const qty = Math.max(1, Math.min(10_000_000, Math.floor(Number(req.qty ?? 1) || 1)));
        if (online) {
          const added = this.giveItem(online, def.id, qty);
          this.sendInventory(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Gave ${added}x ${def.name} (${def.id}) to ${online.displayName}.` };
        }
        const rec = this.db.loadPlayer(account!.id);
        if (!rec) return { ok: false, message: 'Account state not found.', error: 'State not found.' };
        let added = 0;
        if (def.stackable) {
          const existing = rec.inventory.find((s) => s && s.itemId === def.id && !s.noted);
          if (existing) {
            const headroom = 2_147_483_647 - existing.qty;
            const inc = Math.min(qty, Math.max(0, headroom));
            existing.qty += inc;
            added = inc;
          } else {
            const emptyIdx = rec.inventory.findIndex((s) => s === null);
            if (emptyIdx >= 0) {
              rec.inventory[emptyIdx] = { itemId: def.id, qty };
              added = qty;
            }
          }
        } else {
          for (let i = 0; i < INVENTORY_SIZE && added < qty; i++) {
            if (rec.inventory[i] === null) {
              rec.inventory[i] = { itemId: def.id, qty: 1 };
              added++;
            }
          }
        }
        if (added <= 0) {
          return { ok: false, message: `${account!.display_name}'s inventory is full.`, error: 'Inventory full.' };
        }
        this.db.replaceOfflineInventory(account!.id, rec.inventory);
        return {
          ok: true,
          message: `Gave ${added}x ${def.name} (${def.id}) to ${account!.display_name} (offline).`,
        };
      }

      case 'setlevel': {
        const subject = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!subject) return { ok: false, message: 'Target player is not online.', error: 'Player not online.' };
        const tokens = valueStr.split(/\s+/).filter(Boolean);
        const skillKey = (tokens[0] ?? '').toLowerCase() as SkillId;
        if (!SKILL_IDS.includes(skillKey)) {
          return { ok: false, message: `Unknown skill "${skillKey}". Valid: ${SKILL_IDS.join(', ')}`, error: 'Unknown skill.' };
        }
        const lvlRaw = Number(req.qty ?? tokens[1]);
        if (!Number.isFinite(lvlRaw)) return { ok: false, message: 'Level 1..99 required.', error: 'Invalid level.' };
        const lvl = this.applySetPlayerLevel(subject, skillKey, lvlRaw);
        return { ok: true, message: `Set ${subject.displayName}'s ${skillKey} to level ${lvl}.` };
      }

      case 'max': {
        const subject = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!subject) return { ok: false, message: 'Target player is not online.', error: 'Player not online.' };
        this.applyMaxPlayer(subject);
        return { ok: true, message: `Maxed all ${SKILL_IDS.length} skills for ${subject.displayName} (Combat ${subject.combatLevel}).` };
      }

      case 'heal': {
        const subject = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!subject) return { ok: false, message: 'Target player is not online.', error: 'Player not online.' };
        this.applyHealPlayer(subject);
        return { ok: true, message: `Fully restored HP, Prayer, Run & Special Energy for ${subject.displayName}.` };
      }

      case 'god': {
        const subject = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!subject) return { ok: false, message: 'Target player is not online.', error: 'Player not online.' };
        subject.godMode = !subject.godMode;
        if (subject.godMode) this.applyHealPlayer(subject);
        return { ok: true, message: `God Mode ${subject.godMode ? 'ENABLED' : 'DISABLED'} for ${subject.displayName}.` };
      }

      case 'spawn': {
        if (!actorOnline) return { ok: false, message: 'You must be logged into the game world to spawn NPCs.', error: 'Actor not in-game.' };
        const npcKey = valueStr.toLowerCase();
        const arch = NPC_BY_TYPE[npcKey];
        if (!arch) return { ok: false, message: `Unknown NPC "${npcKey}".`, error: 'Unknown NPC.' };
        const pos = this.findNearestWalkable(actorOnline.plane, actorOnline.x + 1, actorOnline.z, 5);
        const npc = this.spawnNpc(arch.typeId, actorOnline.plane, pos.x, pos.z, {
          temporary: true,
          ownerPlayerId: actorOnline.id,
          despawnTicks: 500,
        });
        if (!npc) return { ok: false, message: `Failed to spawn ${npcKey}.`, error: 'Spawn failed.' };
        return { ok: true, message: `Spawned ${arch.name} (${arch.typeId}, id=${npc.id}) at (${pos.x}, ${pos.z}, plane ${actorOnline.plane}).` };
      }

      case 'promote': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        this.db.setAccountAdmin(acc.id, true);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          online.isAdmin = true;
          online.metaVersion++;
          online.metaSlab = null;
          this.sendFullSync(online);
          this.addChat(online, 'You have been promoted to Open OldRune Administrator!', 'milestone');
        }
        return { ok: true, message: `Promoted ${acc.display_name} to Administrator.` };
      }

      case 'demote': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        if (acc.id === actorAccountId) return { ok: false, message: 'You cannot demote yourself.', error: 'Cannot demote yourself.' };
        this.db.setAccountAdmin(acc.id, false);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          if (online.spectator) {
            this.setPlayerSpectator(online, false);
          }
          online.isAdmin = false;
          online.godMode = false;
          online.metaVersion++;
          online.metaSlab = null;
          this.sendFullSync(online);
          this.addChat(online, 'Your Administrator privileges have been revoked.', 'alert');
        }
        return { ok: true, message: `Demoted ${acc.display_name} from Administrator.` };
      }

      // === WAVE 16B: ADMIN PANEL PRO MAX (VAULT, KITS, QUESTS, SKILLS, MAINTENANCE) ===
      case 'open_bank': {
        if (!actorOnline) {
          return {
            ok: false,
            message: 'You must be logged into the game world to open your bank.',
            error: 'Actor not in-game.',
          };
        }
        if (actorOnline.dead) {
          return { ok: false, message: 'Cannot open bank while dead.', error: 'Player dead.' };
        }
        if (actorOnline.spectator) {
          return {
            ok: false,
            message: 'Exit Spectator Mode first to open your Bank vault.',
            error: 'Spectator mode active.',
          };
        }
        if (actorOnline.activeTradeId) {
          return {
            ok: false,
            message: 'Finish your active trade before opening your bank.',
            error: 'Trade active.',
          };
        }
        actorOnline.remoteBankAccess = true;
        if (actorOnline.bankOpen) {
          this.sendBank(actorOnline);
        } else {
          openBank(this, actorOnline);
        }
        if (!actorOnline.bankOpen) {
          actorOnline.remoteBankAccess = false;
          return { ok: false, message: 'Failed to open bank vault.', error: 'Bank unavailable.' };
        }
        this.modalAnchorByPlayer.set(actorOnline.id, {
          plane: actorOnline.plane,
          x: actorOnline.x,
          z: actorOnline.z,
        });
        return { ok: true, message: 'Opened Bank vault remotely.' };
      }

      case 'clear_inv': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        if (online) {
          online.inventory.fill(null);
          this.recalcWeight(online);
          this.sendInventory(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Cleared all 28 inventory slots for ${online.displayName}.` };
        }
        this.db.replaceOfflineInventory(account!.id, new Array(INVENTORY_SIZE).fill(null));
        return { ok: true, message: `Cleared all 28 inventory slots for ${account!.display_name} (offline).` };
      }

      case 'clear_bank': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        if (online) {
          online.bank.items = [];
          online.bank.tabCount = 1;
          online.bank.activeTab = 0;
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Cleared entire Bank vault for ${online.displayName}.` };
        }
        this.db.replaceOfflineBank(account!.id, createEmptyBank());
        return { ok: true, message: `Cleared entire Bank vault for ${account!.display_name} (offline).` };
      }

      case 'clear_equip': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        if (online) {
          for (const slot of EQUIPMENT_SLOTS) {
            delete online.equipment[slot];
          }
          this.recalcWeight(online);
          this.sendEquipment(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Cleared all equipment slots for ${online.displayName}.` };
        }
        this.db.replaceOfflineEquipment(account!.id, {});
        return { ok: true, message: `Cleared all equipment slots for ${account!.display_name} (offline).` };
      }

      case 'delete_inv_slot': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        if (!valueStr) {
          return { ok: false, message: 'Slot index (0..27) or itemId required.', error: 'Missing value.' };
        }
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const inv = online ? online.inventory : rec?.inventory;
        if (!inv) return { ok: false, message: 'Player state not found.', error: 'State not found.' };

        const qtyToRemove =
          req.qty !== undefined && Number.isFinite(req.qty) && req.qty > 0
            ? Math.floor(req.qty)
            : 0;
        let removedDesc = '';

        if (/^\d+$/.test(valueStr)) {
          const slotIdx = Number(valueStr);
          if (slotIdx < 0 || slotIdx >= INVENTORY_SIZE) {
            return { ok: false, message: 'Invalid inventory slot (0..27).', error: 'Invalid slot.' };
          }
          const stack = inv[slotIdx];
          if (!stack) {
            return { ok: false, message: `Inventory slot ${slotIdx} is already empty.`, error: 'Empty slot.' };
          }
          const itemName = ITEMS_BY_ID[stack.itemId]?.name ?? stack.itemId;
          if (qtyToRemove > 0 && qtyToRemove < stack.qty) {
            stack.qty -= qtyToRemove;
            removedDesc = `${qtyToRemove}x ${itemName} (slot ${slotIdx})`;
          } else {
            removedDesc = `${stack.qty}x ${itemName} (slot ${slotIdx})`;
            inv[slotIdx] = null;
          }
        } else {
          const itemId = valueStr.toLowerCase();
          let left = qtyToRemove > 0 ? qtyToRemove : Number.MAX_SAFE_INTEGER;
          let removedTotal = 0;
          for (let i = 0; i < INVENTORY_SIZE && left > 0; i++) {
            const stack = inv[i];
            if (!stack || stack.itemId !== itemId) continue;
            if (stack.qty <= left) {
              removedTotal += stack.qty;
              left -= stack.qty;
              inv[i] = null;
            } else {
              stack.qty -= left;
              removedTotal += left;
              left = 0;
            }
          }
          if (removedTotal <= 0) {
            return { ok: false, message: `Item "${itemId}" not found in inventory.`, error: 'Item not found.' };
          }
          const itemName = ITEMS_BY_ID[itemId]?.name ?? itemId;
          removedDesc = `${removedTotal}x ${itemName}`;
        }

        if (online) {
          this.recalcWeight(online);
          this.sendInventory(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Deleted ${removedDesc} from ${online.displayName}'s inventory.` };
        }
        this.db.replaceOfflineInventory(account!.id, inv);
        return { ok: true, message: `Deleted ${removedDesc} from ${account!.display_name}'s inventory (offline).` };
      }

      case 'delete_bank_item': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        if (!valueStr) {
          return { ok: false, message: 'Item ID required.', error: 'Missing itemId.' };
        }
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const bank = online ? online.bank : rec?.bank;
        if (!bank) return { ok: false, message: 'Bank state not found.', error: 'State not found.' };

        const key = valueStr.toLowerCase();
        const idx = bank.items.findIndex((b) => b.itemId === key);
        if (idx < 0) {
          return { ok: false, message: `Item "${key}" not found in bank.`, error: 'Item not found.' };
        }
        const entry = bank.items[idx];
        const itemName = ITEMS_BY_ID[entry.itemId]?.name ?? entry.itemId;
        const qtyToRemove =
          req.qty !== undefined && Number.isFinite(req.qty) && req.qty > 0
            ? Math.floor(req.qty)
            : 0;
        let removedCount = entry.qty;
        if (qtyToRemove > 0 && qtyToRemove < entry.qty) {
          entry.qty -= qtyToRemove;
          removedCount = qtyToRemove;
        } else {
          bank.items.splice(idx, 1);
        }

        if (online) {
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Deleted ${removedCount}x ${itemName} from ${online.displayName}'s bank.` };
        }
        this.db.replaceOfflineBank(account!.id, bank);
        return { ok: true, message: `Deleted ${removedCount}x ${itemName} from ${account!.display_name}'s bank (offline).` };
      }

      case 'delete_equip_slot': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const slotKey = valueStr.toLowerCase();
        if (!EQUIPMENT_SLOT_SET.has(slotKey)) {
          return { ok: false, message: `Invalid equipment slot "${slotKey}".`, error: 'Invalid slot.' };
        }
        const eqSlot = slotKey as EquipmentSlot;
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const equip = online ? online.equipment : rec?.equipment;
        if (!equip) return { ok: false, message: 'Equipment state not found.', error: 'State not found.' };

        const existing = equip[eqSlot];
        if (!existing) {
          return { ok: false, message: `Equipment slot "${eqSlot}" is already empty.`, error: 'Empty slot.' };
        }
        const itemName = ITEMS_BY_ID[existing.itemId]?.name ?? existing.itemId;
        delete equip[eqSlot];

        if (online) {
          this.recalcWeight(online);
          this.sendEquipment(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Deleted ${itemName} from ${online.displayName}'s ${eqSlot} slot.` };
        }
        this.db.replaceOfflineEquipment(account!.id, equip);
        return { ok: true, message: `Deleted ${itemName} from ${account!.display_name}'s ${eqSlot} slot (offline).` };
      }

      case 'give_bank': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const itemId = valueStr.toLowerCase();
        const def = ITEMS_BY_ID[itemId];
        if (!def) return { ok: false, message: `Unknown item "${itemId}".`, error: 'Unknown item.' };
        const qty = Math.max(1, Math.min(2_000_000_000, Math.floor(Number(req.qty ?? 1) || 1)));

        if (online) {
          const added = this.depositRawIntoBankState(online.bank, def.id, qty);
          if (added <= 0) {
            return { ok: false, message: 'Bank is full or stack limit reached.', error: 'Bank full.' };
          }
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Deposited ${added}x ${def.name} into ${online.displayName}'s bank.` };
        }
        const rec = this.db.loadPlayer(account!.id);
        if (!rec) return { ok: false, message: 'Account state not found.', error: 'State not found.' };
        const added = this.depositRawIntoBankState(rec.bank, def.id, qty);
        if (added <= 0) {
          return { ok: false, message: 'Bank is full or stack limit reached.', error: 'Bank full.' };
        }
        this.db.replaceOfflineBank(account!.id, rec.bank);
        return { ok: true, message: `Deposited ${added}x ${def.name} into ${account!.display_name}'s bank (offline).` };
      }

      case 'give_kit': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const kitKey = valueStr.toLowerCase();
        const kit = ADMIN_LOADOUT_KITS[kitKey];
        if (!kit) {
          return {
            ok: false,
            message: `Unknown kit "${kitKey}". Valid: ${Object.keys(ADMIN_LOADOUT_KITS).join(', ')}`,
            error: 'Unknown kit.',
          };
        }

        let toInvCount = 0;
        let toBankCount = 0;
        if (online) {
          for (const entry of kit) {
            if (!ITEMS_BY_ID[entry.itemId]) continue;
            const addedInv = this.giveItem(online, entry.itemId, entry.qty, { dropIfFull: false });
            if (addedInv > 0) toInvCount++;
            const overflow = entry.qty - addedInv;
            if (overflow > 0) {
              const addedBank = this.depositRawIntoBankState(online.bank, entry.itemId, overflow);
              if (addedBank > 0) toBankCount++;
            }
          }
          this.recalcWeight(online);
          this.sendInventory(online);
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: `Granted kit "${kitKey}" to ${online.displayName} (${toInvCount} to inv${toBankCount > 0 ? `, ${toBankCount} overflow to bank` : ''}).`,
          };
        }

        const rec = this.db.loadPlayer(account!.id);
        if (!rec) return { ok: false, message: 'Account state not found.', error: 'State not found.' };
        for (const entry of kit) {
          if (!ITEMS_BY_ID[entry.itemId]) continue;
          const addedBank = this.depositRawIntoBankState(rec.bank, entry.itemId, entry.qty);
          if (addedBank > 0) toBankCount++;
        }
        this.db.replaceOfflineBank(account!.id, rec.bank);
        return {
          ok: true,
          message: `Deposited kit "${kitKey}" (${toBankCount} entries) into ${account!.display_name}'s bank (offline).`,
        };
      }

      case 'complete_quest': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const qKey = valueStr.toLowerCase();
        const isAll = qKey === 'all' || qKey === '';
        const targetQuest = !isAll ? QUESTS_BY_ID[qKey as QuestId] : null;
        if (!isAll && !targetQuest) {
          return { ok: false, message: `Unknown quest "${qKey}".`, error: 'Unknown quest.' };
        }

        if (online) {
          if (isAll) {
            for (const q of QUESTS) online.quests[q.id] = q.completeStage;
          } else {
            online.quests[targetQuest!.id] = targetQuest!.completeStage;
          }
          online.questPoints = getTotalQuestPoints(online.quests);
          this.sendQuests(online);
          this.sendFullSync(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: isAll
              ? `Completed all ${QUESTS.length} quests for ${online.displayName} (${online.questPoints} QP).`
              : `Completed "${targetQuest!.name}" for ${online.displayName}.`,
          };
        }

        const rec = this.db.loadPlayer(account!.id);
        if (!rec) return { ok: false, message: 'Account state not found.', error: 'State not found.' };
        if (isAll) {
          for (const q of QUESTS) rec.quests[q.id] = q.completeStage;
        } else {
          rec.quests[targetQuest!.id] = targetQuest!.completeStage;
        }
        this.db.replaceOfflineQuests(account!.id, rec.quests);
        return {
          ok: true,
          message: isAll
            ? `Completed all ${QUESTS.length} quests for ${account!.display_name} (offline).`
            : `Completed "${targetQuest!.name}" for ${account!.display_name} (offline).`,
        };
      }

      case 'reset_quest': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const qKey = valueStr.toLowerCase();
        const isAll = qKey === 'all' || qKey === '';
        const targetQuest = !isAll ? QUESTS_BY_ID[qKey as QuestId] : null;
        if (!isAll && !targetQuest) {
          return { ok: false, message: `Unknown quest "${qKey}".`, error: 'Unknown quest.' };
        }

        if (online) {
          if (isAll) {
            for (const q of QUESTS) online.quests[q.id] = 0;
          } else {
            online.quests[targetQuest!.id] = 0;
          }
          online.questPoints = getTotalQuestPoints(online.quests);
          this.sendQuests(online);
          this.sendFullSync(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: isAll
              ? `Reset all ${QUESTS.length} quests for ${online.displayName}.`
              : `Reset "${targetQuest!.name}" to stage 0 for ${online.displayName}.`,
          };
        }

        const rec = this.db.loadPlayer(account!.id);
        if (!rec) return { ok: false, message: 'Account state not found.', error: 'State not found.' };
        if (isAll) {
          for (const q of QUESTS) rec.quests[q.id] = 0;
        } else {
          rec.quests[targetQuest!.id] = 0;
        }
        this.db.replaceOfflineQuests(account!.id, rec.quests);
        return {
          ok: true,
          message: isAll
            ? `Reset all ${QUESTS.length} quests for ${account!.display_name} (offline).`
            : `Reset "${targetQuest!.name}" to stage 0 for ${account!.display_name} (offline).`,
        };
      }

      case 'reset_skills': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const fresh = createInitialSkills();
        if (online) {
          online.skills = fresh;
          online.combatLevel = combatLevel(fresh);
          online.totalLevel = totalLevel(fresh);
          online.currentHp = 10;
          online.currentPrayer = 1;
          online.activePrayers = [];
          online.metaVersion = ((online.metaVersion + 1) & 0xffff) || 1;
          online.metaSlab = null;
          this.tickMetaDirtyPlayers.push(online);
          this.sendSkills(online);
          this.sendPrayers(online);
          this.sendFullSync(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: `Reset all ${SKILL_IDS.length} skills for ${online.displayName} (Combat ${online.combatLevel}).`,
          };
        }
        this.db.replaceOfflineSkills(account!.id, fresh, 10, 1);
        return {
          ok: true,
          message: `Reset all ${SKILL_IDS.length} skills for ${account!.display_name} (offline).`,
        };
      }

      case 'skip_tutorial': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const isInTutorialZone = (x: number, z: number) =>
          (x >= 685 && x <= 795 && z >= 945 && z <= 1020) ||
          (x >= 835 && x <= 905 && z >= 10 && z <= 70);

        if (online) {
          online.tutorialStep = 25;
          online.makeoverDone = true;
          if (isInTutorialZone(online.x, online.z)) {
            this.teleportPlayer(online, LUMBRIDGE_SPAWN.plane, LUMBRIDGE_SPAWN.x, LUMBRIDGE_SPAWN.z, true);
          }
          this.sendTutorialState(online);
          this.sendFullSync(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `Skipped Tutorial Island for ${online.displayName}.` };
        }
        const rec = this.db.loadPlayer(account!.id);
        const movePos =
          rec && isInTutorialZone(rec.x, rec.z)
            ? { plane: LUMBRIDGE_SPAWN.plane, x: LUMBRIDGE_SPAWN.x, z: LUMBRIDGE_SPAWN.z }
            : undefined;
        this.db.updateOfflineTutorialAndPosition(account!.id, 25, true, movePos);
        return { ok: true, message: `Skipped Tutorial Island for ${account!.display_name} (offline).` };
      }

      case 'clear_temp_npcs': {
        const removed = this.sweepTemporaryNpcs();
        return {
          ok: true,
          message: `Despawned ${removed} temporary admin-spawned NPC${removed === 1 ? '' : 's'}.`,
        };
      }

      case 'clear_ground': {
        const nearby = valueStr.toLowerCase() === 'nearby' && actorOnline
          ? { plane: actorOnline.plane, x: actorOnline.x, z: actorOnline.z, radius: 40 }
          : undefined;
        const removed = this.sweepLooseGroundItems(nearby);
        return {
          ok: true,
          message: `Cleared ${removed} loose ground drop${removed === 1 ? '' : 's'}${nearby ? ' within 40 tiles' : ''}.`,
        };
      }

      case 'save_all': {
        let saved = 0;
        for (const p of this.playersByAccountId.values()) {
          if (p.ephemeral || p.isBot || p.accountId <= 0) continue;
          p.dirty = true;
          p.dirtyMask = DirtyFlag.ALL;
          this.db.savePlayer(p, this.tick);
          saved++;
        }
        this.dirtySaveQueue.clear();
        this.db.checkpointWal();
        return {
          ok: true,
          message: `Saved ${saved} online account${saved === 1 ? '' : 's'} and checkpointed SQLite WAL.`,
        };
      }

      case 'kick_all': {
        const msg = reasonStr || 'Server maintenance — please reconnect shortly.';
        const targets: ServerPlayer[] = [];
        for (const p of this.players.values()) {
          if (p.isBot || this.isAdminPlayer(p)) continue;
          targets.push(p);
        }
        for (const t of targets) {
          this.addChat(t, msg, 'alert');
          const ws = t.ws;
          this.disconnectPlayer(t.id);
          try {
            ws?.close(4001, msg);
          } catch {
            // ignore
          }
        }
        return {
          ok: true,
          message: `Disconnected ${targets.length} non-admin player${targets.length === 1 ? '' : 's'}.`,
        };
      }

      // === WAVE 16D: SPIGOT / ESSENTIALSX / CLEARLAGG / CHATCONTROL / MAINTENANCE ===
      case 'freeze': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        if (target.accountId === actorAccountId) {
          return { ok: false, message: 'You cannot freeze yourself.', error: 'Cannot freeze yourself.' };
        }
        target.frozen = true;
        this.clearPlayerActions(target, false);
        clearPlayerPath(target);
        this.clearLastPathKey(target.id);
        this.sendJson(target, { t: 'admin_fx', kind: 'frozen_state', frozen: true });
        this.addChat(target, 'You have been frozen by an administrator.', 'alert');
        return { ok: true, message: `Froze ${target.displayName}.` };
      }

      case 'unfreeze': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        target.frozen = false;
        this.sendJson(target, { t: 'admin_fx', kind: 'frozen_state', frozen: false });
        this.addChat(target, 'You have been unfrozen by an administrator.', 'milestone');
        return { ok: true, message: `Unfroze ${target.displayName}.` };
      }

      case 'smite': {
        const target = targetName ? this.resolveAdminTargetOnline(targetName) : actorOnline;
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        const safeDmg = target.currentHp > 1
          ? Math.min(target.currentHp - 1, Math.max(1, Math.floor(target.currentHp * 0.5)))
          : 0;
        if (safeDmg > 0) {
          target.currentHp = Math.max(1, target.currentHp - safeDmg);
          target.skills.hitpoints.boostedLevel = target.currentHp;
        }
        this.queueHitsplat(
          {
            targetKind: 0,
            targetId: target.id,
            damage: safeDmg,
            hitType: safeDmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
          },
          target.plane,
          target.x,
          target.z
        );
        this.playPlayerAnim(target, 'teleport_cast', 2);
        this.broadcastSfx(target.plane, target.x, target.z, 'magic_cast', 16);
        this.broadcastGlobal(`${target.displayName} has been smitten by an administrator!`, 'alert');
        return { ok: true, message: `Smitten ${target.displayName} (${safeDmg} zap damage, HP ${target.currentHp}).` };
      }

      case 'kill': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        if (target.dead) {
          return { ok: false, message: `${target.displayName} is already dead.`, error: 'Already dead.' };
        }
        target.godMode = false;
        target.currentHp = 0;
        target.skills.hitpoints.boostedLevel = 0;
        this.handlePlayerDeath(target, null);
        return { ok: true, message: `Slain ${target.displayName}.` };
      }

      case 'heal_all': {
        let count = 0;
        for (const p of this.players.values()) {
          if (p.isBot || p.dead) continue;
          this.applyHealPlayer(p);
          count++;
        }
        this.broadcastGlobal(
          `[Server Event] All online players have been fully restored by ${actorName}!`,
          'milestone'
        );
        return { ok: true, message: `Healed all ${count} online player${count === 1 ? '' : 's'}.` };
      }

      case 'tpall': {
        if (!actorOnline) {
          return {
            ok: false,
            message: 'You must be logged into the game world to teleport all players.',
            error: 'Actor not in-game.',
          };
        }
        let moved = 0;
        const offsets = [
          [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
          [1, 1], [-1, 1], [1, -1], [-1, -1],
          [2, 0], [-2, 0], [0, 2], [0, -2],
        ];
        for (const p of this.players.values()) {
          if (p.isBot || p.dead || this.isAdminPlayer(p)) continue;
          const off = offsets[moved % offsets.length];
          const dest = this.findNearestWalkable(
            actorOnline.plane,
            actorOnline.x + off[0],
            actorOnline.z + off[1],
            8
          );
          this.playPlayerAnim(p, 'teleport_cast', 2);
          this.teleportPlayer(p, actorOnline.plane, dest.x, dest.z, true);
          this.addChat(p, `You have been summoned to a server event by ${actorName}!`, 'milestone');
          moved++;
        }
        this.broadcastSfx(actorOnline.plane, actorOnline.x, actorOnline.z, 'teleport', 16);
        return {
          ok: true,
          message: `Teleported ${moved} non-admin player${moved === 1 ? '' : 's'} to (${actorOnline.x}, ${actorOnline.z}, plane ${actorOnline.plane}).`,
        };
      }

      case 'clearlag': {
        const groundCount = this.sweepLooseGroundItems();
        const npcCount = this.sweepTemporaryNpcs();
        const notice = `[ClearLag] Swept ${groundCount} loose ground item${groundCount === 1 ? '' : 's'} and ${npcCount} temporary NPC${npcCount === 1 ? '' : 's'}!`;
        this.broadcastGlobal(notice, 'milestone');
        return { ok: true, message: notice };
      }

      case 'xp_rate': {
        const raw = Number(req.qty ?? valueStr);
        const rate = Math.floor(raw);
        if (!VALID_XP_RATES.has(rate)) {
          return { ok: false, message: 'XP rate must be 1, 2, 3, 5, or 10.', error: 'Invalid XP rate.' };
        }
        this.xpRate = rate;
        const notice = `[Server Event] Global XP Rate set to ${rate}x!`;
        this.broadcastGlobal(notice, 'milestone');
        return { ok: true, message: notice };
      }

      case 'drop_party': {
        if (!actorOnline) {
          return {
            ok: false,
            message: 'You must be logged into the game world to host a Drop Party.',
            error: 'Actor not in-game.',
          };
        }
        const itemId = (valueStr || 'coins').toLowerCase();
        const def = ITEMS_BY_ID[itemId];
        if (!def) return { ok: false, message: `Unknown item "${itemId}".`, error: 'Unknown item.' };
        const qtyPerDrop = Math.max(1, Math.min(10_000_000, Math.floor(Number(req.qty ?? 1000) || 1)));
        const ringOffsets: Array<[number, number]> = [
          [-3, -2], [0, -3], [3, -2], [4, 0], [3, 2],
          [0, 3], [-3, 2], [-4, 0], [-2, -1], [2, 1],
        ];
        let dropped = 0;
        for (const [dx, dz] of ringOffsets) {
          const pos = this.findNearestWalkable(
            actorOnline.plane,
            actorOnline.x + dx,
            actorOnline.z + dz,
            5
          );
          this.addGroundItem(def.id, qtyPerDrop, actorOnline.plane, pos.x, pos.z, {
            ownerPlayerId: null,
            publicTicks: 0,
            despawnTicks: 300,
          });
          dropped++;
        }
        this.broadcastSfx(actorOnline.plane, actorOnline.x, actorOnline.z, 'coins', 16);
        const zoneName = getZoneAt(actorOnline.x, actorOnline.z).name;
        const notice = `[Drop Party] ${actorName} scattered ${dropped}x (${qtyPerDrop.toLocaleString()} ${def.name}) around ${zoneName}!`;
        this.broadcastGlobal(notice, 'milestone');
        return { ok: true, message: notice };
      }

      case 'mute_chat': {
        const lower = valueStr.toLowerCase();
        this.chatMuted =
          lower === 'on' || lower === 'true' || lower === '1'
            ? true
            : lower === 'off' || lower === 'false' || lower === '0'
              ? false
              : !this.chatMuted;
        const notice = this.chatMuted
          ? '[ChatControl] Global public chat has been LOCKED by an administrator.'
          : '[ChatControl] Global public chat has been UNLOCKED.';
        this.broadcastGlobal(notice, this.chatMuted ? 'alert' : 'milestone');
        return { ok: true, message: notice };
      }

      case 'slow_chat': {
        const raw = Number(req.qty ?? valueStr);
        const secs = Math.floor(raw);
        if (!VALID_SLOW_CHAT_SECONDS.has(secs)) {
          return { ok: false, message: 'Slowmode must be 0, 3, 5, or 10 seconds.', error: 'Invalid slowmode.' };
        }
        this.chatSlowSeconds = secs;
        const notice =
          secs > 0
            ? `[ChatControl] Global chat slowmode enabled (${secs}s between messages).`
            : '[ChatControl] Global chat slowmode disabled.';
        this.broadcastGlobal(notice, 'milestone');
        return { ok: true, message: notice };
      }

      case 'clear_chat': {
        this.broadcastAdminFx('clear_chat');
        return { ok: true, message: 'Cleared public chat for all connected players.' };
      }

      case 'staff_chat': {
        const msg = (valueStr || reasonStr).replace(CONTROL_CHARS_RE, '').trim().slice(0, 200);
        if (!msg) return { ok: false, message: 'Staff chat message required.', error: 'Empty message.' };
        let recipients = 0;
        for (const p of this.players.values()) {
          if (p.isBot || !this.isAdminPlayer(p)) continue;
          this.addChat(p, `[Staff] ${actorName}: ${msg}`, 'milestone');
          recipients++;
        }
        return { ok: true, message: `Sent staff chat to ${recipients} online admin${recipients === 1 ? '' : 's'}.` };
      }

      case 'title_broadcast': {
        const title = (valueStr || 'Server Announcement').replace(CONTROL_CHARS_RE, '').trim().slice(0, 120);
        const subtitle = reasonStr.slice(0, 160);
        if (!title) return { ok: false, message: 'Title text required.', error: 'Missing title.' };
        this.broadcastAdminFx('title_banner', title, subtitle);
        this.broadcastAnnouncement(subtitle ? `${title} — ${subtitle}` : title, actorName);
        return { ok: true, message: `Broadcasted title banner: "${title}"${subtitle ? ` (${subtitle})` : ''}` };
      }

      case 'maintenance': {
        const lower = valueStr.toLowerCase();
        this.maintenanceMode =
          lower === 'on' || lower === 'true' || lower === '1'
            ? true
            : lower === 'off' || lower === 'false' || lower === '0'
              ? false
              : !this.maintenanceMode;
        if (reasonStr) {
          this.maintenanceReason = reasonStr;
        }
        const statusMsg = this.maintenanceMode
          ? `Maintenance Mode ENABLED (${this.maintenanceReason}). Only administrators may connect.`
          : 'Maintenance Mode DISABLED. Server is open to all players.';
        this.broadcastGlobal(`[Maintenance] ${statusMsg}`, this.maintenanceMode ? 'alert' : 'milestone');
        return { ok: true, message: statusMsg };
      }

      // === WAVE 16E: TIMED BONUS EVENTS, BIDIRECTIONAL OPENINV EDITOR, JAIL & TEMP-BAN ===
      case 'start_event': {
        let cfg: Record<string, unknown> = {};
        if (valueStr.startsWith('{')) {
          try {
            const parsed = JSON.parse(valueStr);
            if (parsed && typeof parsed === 'object') cfg = parsed as Record<string, unknown>;
          } catch {
            return { ok: false, message: 'Invalid event JSON payload.', error: 'Invalid JSON.' };
          }
        } else {
          // Support compact fallback: value = "xp_boost" | "drop_rate" | "gold_boost"
          cfg = { kind: valueStr || 'xp_boost', multiplier: req.qty ?? 2, durationMinutes: 60 };
        }
        const rawKind = String(cfg.kind ?? 'xp_boost').toLowerCase();
        if (rawKind !== 'xp_boost' && rawKind !== 'drop_rate' && rawKind !== 'gold_boost') {
          return { ok: false, message: 'Event kind must be xp_boost, drop_rate, or gold_boost.', error: 'Invalid kind.' };
        }
        const rawMult = Number(cfg.multiplier ?? req.qty ?? 2);
        const mult = VALID_EVENT_MULTIPLIERS.has(rawMult) ? rawMult : 2;
        const rawDur = Number(cfg.durationMinutes ?? cfg.duration ?? 60);
        const durMins = Number.isFinite(rawDur) && rawDur > 0 ? Math.min(10_080, Math.floor(rawDur)) : 0;
        let skillScope: SkillId | 'all' | undefined;
        if (rawKind === 'xp_boost') {
          const rawSkill = String(cfg.skill ?? 'all').toLowerCase();
          skillScope = rawSkill === 'all' || !rawSkill
            ? 'all'
            : SKILL_IDS.includes(rawSkill as SkillId)
              ? (rawSkill as SkillId)
              : 'all';
        }
        const defaultLabel =
          rawKind === 'xp_boost'
            ? skillScope && skillScope !== 'all'
              ? `${mult}x ${skillScope[0].toUpperCase()}${skillScope.slice(1)} XP Boost`
              : `${mult}x Global XP Event`
            : rawKind === 'drop_rate'
              ? `${mult}x Drop Rate Boost`
              : `${mult}x Gold Drop Boost`;
        const customLabel =
          typeof cfg.label === 'string'
            ? cfg.label.replace(CONTROL_CHARS_RE, '').trim().slice(0, 64)
            : '';
        const label = customLabel || defaultLabel;
        const now = Date.now();
        const ev: ServerBonusEvent = {
          id: `evt_${now.toString(36)}_${this.nextEventSeq++}`,
          kind: rawKind,
          label,
          multiplier: mult,
          ...(skillScope ? { skill: skillScope } : {}),
          startedAt: now,
          endsAt: durMins > 0 ? now + durMins * 60_000 : 0,
          createdBy: actorName,
        };
        this.activeEvents.push(ev);
        const durText = durMins > 0 ? ` for ${durMins} minutes` : ' (until cancelled)';
        const notice = `[Server Event] ${label} (${mult}x) is now LIVE${durText}!`;
        this.broadcastGlobal(notice, 'milestone');
        this.broadcastEventsSync();
        this.broadcastAdminFx('title_banner', label, `${mult}x Bonus Event LIVE${durText}!`);
        return { ok: true, message: `Started event "${label}" (${ev.id}, ${mult}x${durText}).` };
      }

      case 'stop_event': {
        const key = valueStr;
        if (!key || key.toLowerCase() === 'all') {
          const count = this.activeEvents.length;
          this.activeEvents.length = 0;
          this.broadcastEventsSync();
          if (count > 0) {
            this.broadcastGlobal('[Server Event] All active bonus events have ended.', 'milestone');
          }
          return { ok: true, message: `Stopped ${count} active bonus event${count === 1 ? '' : 's'}.` };
        }
        const idx = this.activeEvents.findIndex((e) => e.id === key);
        if (idx < 0) {
          return { ok: false, message: `Event "${key}" not found.`, error: 'Event not found.' };
        }
        const [removed] = this.activeEvents.splice(idx, 1);
        this.broadcastGlobal(`[Server Event] ${removed.label} has ended.`, 'milestone');
        this.broadcastEventsSync();
        return { ok: true, message: `Stopped event "${removed.label}" (${removed.id}).` };
      }

      case 'extend_event': {
        const ev = this.activeEvents.find((e) => e.id === valueStr);
        if (!ev) {
          return { ok: false, message: `Event "${valueStr}" not found.`, error: 'Event not found.' };
        }
        const extraMins = Math.max(1, Math.min(10_080, Math.floor(Number(req.qty ?? 15) || 15)));
        const base = ev.endsAt > 0 ? Math.max(Date.now(), ev.endsAt) : Date.now();
        ev.endsAt = base + extraMins * 60_000;
        this.broadcastGlobal(
          `[Server Event] ${ev.label} has been extended by +${extraMins} minutes!`,
          'milestone'
        );
        this.broadcastEventsSync();
        return { ok: true, message: `Extended "${ev.label}" by +${extraMins}m.` };
      }

      case 'set_inv_qty': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const inv = online ? online.inventory : rec?.inventory;
        if (!inv) return { ok: false, message: 'Player state not found.', error: 'State not found.' };
        const slotIdx = /^\d+$/.test(valueStr) ? Number(valueStr) : -1;
        if (slotIdx < 0 || slotIdx >= INVENTORY_SIZE) {
          return { ok: false, message: 'Inventory slot index 0..27 required.', error: 'Invalid slot.' };
        }
        const stack = inv[slotIdx];
        if (!stack) {
          return { ok: false, message: `Inventory slot ${slotIdx} is empty.`, error: 'Empty slot.' };
        }
        const newQty = Math.max(0, Math.min(2_147_483_647, Math.floor(Number(req.qty ?? 0))));
        const itemName = ITEMS_BY_ID[stack.itemId]?.name ?? stack.itemId;
        if (newQty <= 0) {
          inv[slotIdx] = null;
        } else {
          stack.qty = newQty;
        }
        if (online) {
          this.recalcWeight(online);
          this.sendInventory(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: newQty <= 0
              ? `Removed ${itemName} from slot ${slotIdx} for ${online.displayName}.`
              : `Set slot ${slotIdx} (${itemName}) qty to ${newQty.toLocaleString()} for ${online.displayName}.`,
          };
        }
        this.db.replaceOfflineInventory(account!.id, inv);
        return {
          ok: true,
          message: newQty <= 0
            ? `Removed ${itemName} from slot ${slotIdx} for ${account!.display_name} (offline).`
            : `Set slot ${slotIdx} (${itemName}) qty to ${newQty.toLocaleString()} for ${account!.display_name} (offline).`,
        };
      }

      case 'set_bank_qty': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const itemId = valueStr.toLowerCase();
        const def = ITEMS_BY_ID[itemId];
        if (!def) return { ok: false, message: `Unknown item "${itemId}".`, error: 'Unknown item.' };
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const bank = online ? online.bank : rec?.bank;
        if (!bank) return { ok: false, message: 'Bank state not found.', error: 'State not found.' };

        const newQty = Math.max(0, Math.min(2_147_483_647, Math.floor(Number(req.qty ?? 0))));
        const idx = bank.items.findIndex((b) => b.itemId === def.id);
        if (newQty <= 0) {
          if (idx >= 0) bank.items.splice(idx, 1);
        } else if (idx >= 0) {
          bank.items[idx].qty = newQty;
        } else {
          if (bank.items.length >= BANK_SIZE) {
            return { ok: false, message: 'Bank is full.', error: 'Bank full.' };
          }
          bank.items.push({ itemId: def.id, qty: newQty, tab: 0 });
        }

        if (online) {
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return {
            ok: true,
            message: newQty <= 0
              ? `Removed ${def.name} from ${online.displayName}'s bank.`
              : `Set ${def.name} qty to ${newQty.toLocaleString()} in ${online.displayName}'s bank.`,
          };
        }
        this.db.replaceOfflineBank(account!.id, bank);
        return {
          ok: true,
          message: newQty <= 0
            ? `Removed ${def.name} from ${account!.display_name}'s bank (offline).`
            : `Set ${def.name} qty to ${newQty.toLocaleString()} in ${account!.display_name}'s bank (offline).`,
        };
      }

      case 'eco_gp': {
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const mode = (valueStr || 'give').toLowerCase();
        if (mode !== 'give' && mode !== 'take' && mode !== 'set') {
          return { ok: false, message: 'eco_gp mode must be give, take, or set.', error: 'Invalid mode.' };
        }
        const amount = Math.max(0, Math.min(2_000_000_000, Math.floor(Number(req.qty ?? 0))));
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const inv = online ? online.inventory : rec?.inventory;
        const bank = online ? online.bank : rec?.bank;
        if (!inv || !bank) return { ok: false, message: 'Player state not found.', error: 'State not found.' };

        const clearAllCoins = () => {
          for (let i = 0; i < INVENTORY_SIZE; i++) {
            if (inv[i]?.itemId === 'coins') inv[i] = null;
          }
          const bIdx = bank.items.findIndex((b) => b.itemId === 'coins');
          if (bIdx >= 0) bank.items.splice(bIdx, 1);
        };

        let detail = '';
        if (mode === 'give') {
          if (amount <= 0) return { ok: false, message: 'Amount must be > 0.', error: 'Invalid qty.' };
          if (online) {
            const addedInv = this.giveItem(online, 'coins', amount, { dropIfFull: false });
            const rem = amount - addedInv;
            if (rem > 0) this.depositRawIntoBankState(bank, 'coins', rem);
          } else {
            this.depositRawIntoBankState(bank, 'coins', amount);
          }
          detail = `Added ${amount.toLocaleString()} gp`;
        } else if (mode === 'take') {
          let left = amount;
          let taken = 0;
          for (let i = 0; i < INVENTORY_SIZE && left > 0; i++) {
            const st = inv[i];
            if (!st || st.itemId !== 'coins') continue;
            if (st.qty <= left) {
              taken += st.qty;
              left -= st.qty;
              inv[i] = null;
            } else {
              st.qty -= left;
              taken += left;
              left = 0;
            }
          }
          if (left > 0) {
            const bIdx = bank.items.findIndex((b) => b.itemId === 'coins');
            if (bIdx >= 0) {
              const entry = bank.items[bIdx];
              if (entry.qty <= left) {
                taken += entry.qty;
                left -= entry.qty;
                bank.items.splice(bIdx, 1);
              } else {
                entry.qty -= left;
                taken += left;
                left = 0;
              }
            }
          }
          detail = `Removed ${taken.toLocaleString()} gp`;
        } else {
          // mode === 'set'
          clearAllCoins();
          if (amount > 0) {
            if (online) {
              const addedInv = this.giveItem(online, 'coins', amount, { dropIfFull: false });
              const rem = amount - addedInv;
              if (rem > 0) this.depositRawIntoBankState(bank, 'coins', rem);
            } else {
              this.depositRawIntoBankState(bank, 'coins', amount);
            }
          }
          detail = `Set GP balance to ${amount.toLocaleString()} gp`;
        }

        if (online) {
          this.recalcWeight(online);
          this.sendInventory(online);
          this.markDirty(online, DirtyFlag.BANK);
          if (online.bankOpen) this.sendBank(online);
          this.savePlayerDirty(online, true);
          return { ok: true, message: `${detail} for ${online.displayName}.` };
        }
        this.db.replaceOfflineInventory(account!.id, inv);
        this.db.replaceOfflineBank(account!.id, bank);
        return { ok: true, message: `${detail} for ${account!.display_name} (offline).` };
      }

      case 'clone_inv': {
        if (!actorOnline) {
          return {
            ok: false,
            message: 'You must be logged into the game world to clone a loadout.',
            error: 'Actor not in-game.',
          };
        }
        if (!targetName) {
          return { ok: false, message: 'Target username required.', error: 'Missing target.' };
        }
        const { online, account } = this.resolveAdminSubject(targetName, actorAccountId, actorOnline);
        if (!online && !account) {
          return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        }
        const rec = online ? null : this.db.loadPlayer(account!.id);
        const srcInv = online ? online.inventory : rec?.inventory;
        const srcEquip = online ? online.equipment : rec?.equipment;
        if (!srcInv || !srcEquip) {
          return { ok: false, message: 'Source player state not found.', error: 'State not found.' };
        }
        for (let i = 0; i < INVENTORY_SIZE; i++) {
          const st = srcInv[i];
          actorOnline.inventory[i] = st ? { itemId: st.itemId, qty: st.qty, ...(st.noted ? { noted: true } : {}) } : null;
        }
        for (const slot of EQUIPMENT_SLOTS) {
          const eq = srcEquip[slot];
          if (eq && eq.qty > 0) {
            actorOnline.equipment[slot] = { itemId: eq.itemId, qty: eq.qty };
          } else {
            delete actorOnline.equipment[slot];
          }
        }
        this.recalcWeight(actorOnline);
        this.sendInventory(actorOnline);
        this.sendEquipment(actorOnline);
        this.savePlayerDirty(actorOnline, true);
        const srcName = online?.displayName ?? account!.display_name;
        return { ok: true, message: `Cloned Inventory & Equipment loadout from ${srcName}.` };
      }

      case 'jail': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        if (target.accountId === actorAccountId) {
          return { ok: false, message: 'You cannot jail yourself.', error: 'Cannot jail yourself.' };
        }
        const cell = isWalkableTile(this.map, PORT_SARIM_JAIL.plane, PORT_SARIM_JAIL.x, PORT_SARIM_JAIL.z)
          ? PORT_SARIM_JAIL
          : { plane: PORT_SARIM_JAIL.plane, ...this.findNearestWalkable(PORT_SARIM_JAIL.plane, PORT_SARIM_JAIL.x, PORT_SARIM_JAIL.z, 8) };
        target.jailed = true;
        this.clearPlayerActions(target, false);
        clearPlayerPath(target);
        this.clearLastPathKey(target.id);
        this.teleportPlayer(target, cell.plane, cell.x, cell.z, true);
        this.addChat(
          target,
          `You have been jailed in Port Sarim Jail by an administrator.${reasonStr ? ` Reason: ${reasonStr}` : ''}`,
          'alert'
        );
        return {
          ok: true,
          message: `Jailed ${target.displayName} in Port Sarim Jail (${cell.x}, ${cell.z}).`,
        };
      }

      case 'unjail': {
        const target = this.resolveAdminTargetOnline(targetName);
        if (!target) {
          return { ok: false, message: `Player "${targetName}" is not online.`, error: 'Player not online.' };
        }
        target.jailed = false;
        this.teleportPlayer(target, LUMBRIDGE_SPAWN.plane, LUMBRIDGE_SPAWN.x, LUMBRIDGE_SPAWN.z, true);
        this.addChat(target, 'You have been released from jail by an administrator.', 'milestone');
        return { ok: true, message: `Released ${target.displayName} from jail to Lumbridge.` };
      }

      case 'tempban': {
        const acc = targetName ? this.db.getAccountByUsername(targetName) : null;
        if (!acc) return { ok: false, message: `Account "${targetName}" not found.`, error: 'Account not found.' };
        if (acc.id === actorAccountId) {
          return { ok: false, message: 'You cannot temp-ban yourself.', error: 'Cannot temp-ban yourself.' };
        }
        const rawMins = Number(req.qty ?? (valueStr || 60));
        const mins = Number.isFinite(rawMins) ? Math.max(1, Math.min(525_600, Math.floor(rawMins))) : 60;
        const bannedUntil = Date.now() + mins * 60_000;
        const reason = reasonStr || `Temporarily banned (${mins}m) by administrator`;
        this.db.setAccountTempBan(acc.id, bannedUntil, reason);
        this.revokeAccountSessionsFn?.(acc.id);
        const online = this.playersByAccountId.get(acc.id);
        if (online) {
          this.addChat(
            online,
            `Your account has been temporarily banned for ${mins} minute${mins === 1 ? '' : 's'}. Reason: ${reason}`,
            'alert'
          );
          const ws = online.ws;
          this.disconnectPlayer(online.id);
          try {
            ws?.close(4003, reason);
          } catch {
            // ignore
          }
        }
        return {
          ok: true,
          message: `Temp-banned ${acc.display_name} for ${mins} minute${mins === 1 ? '' : 's'} (${reason}).`,
        };
      }

      default:
        return { ok: false, message: `Unknown admin action "${String(action)}".`, error: 'Unknown action.' };
    }
  }

  private handleSlashCommand(player: ServerPlayer, rawText: string): void {
    const cleaned = rawText.replace(CONTROL_CHARS_RE, '').trim().replace(/^::/, '');
    const parts = cleaned.split(/\s+/);
    const cmd = (parts[0] ?? '').toLowerCase();

    if (cmd === 'players') {
      const isAdmin = this.isAdminPlayer(player);
      const humans = isAdmin ? this.getHumanCount() : this.getVisibleHumanCount();
      const bots = this.botManager.count;
      const specSuffix = isAdmin && this.spectatorCount > 0 ? `, ${this.spectatorCount} spectating` : '';
      this.addChat(
        player,
        `Online: ${humans + bots} players (${humans} human${specSuffix}, ${bots} bots) | Avg tick: ${this.avgTickMs.toFixed(2)}ms.`,
        'game'
      );
      if (isAdmin) {
        const list: string[] = [];
        for (const p of this.players.values()) {
          if (p.isBot) continue;
          list.push(`${p.displayName}${p.spectator ? '[SPEC]' : ''} (${p.x},${p.z},p${p.plane})`);
          if (list.length >= 25) break;
        }
        if (list.length > 0) {
          this.addChat(player, `Players: ${list.join(', ')}${humans > list.length ? ` (+${humans - list.length} more)` : ''}`, 'game');
        }
      }
      return;
    }

    if (cmd === 'pos' || cmd === 'coords') {
      const zone = getZoneAt(player.x, player.z);
      const wildy = getWildernessLevel(player.x, player.z, player.plane);
      const wildySuffix = wildy > 0 ? ` | Wilderness Level ${wildy}` : '';
      this.addChat(
        player,
        `Position: (${player.x}, ${player.z}, plane ${player.plane}) — ${zone.name}${wildySuffix}`,
        'game'
      );
      return;
    }

    if (cmd === 'help') {
      const isAdmin = this.isAdminPlayer(player);
      this.addChat(
        player,
        isAdmin
          ? 'Commands: ::players | ::pos | ::help | ::adminhelp'
          : 'Commands: ::players | ::pos | ::help',
        'game'
      );
      return;
    }

    // STRICT ADMIN RBAC: block ALL privileged commands for regular players!
    if (!this.isAdminPlayer(player)) {
      this.addChat(player, 'Unknown command.', 'game');
      return;
    }

    if (cmd === 'adminhelp') {
      this.addChat(
        player,
        'Admin: ::spectate (::vanish/::ghost/::spec) | ::flyspeed <1..5> | ::plane <0..2> | ::announce <msg> | ::players | ::kick | ::mute | ::unmute | ::ban | ::unban',
        'game'
      );
      this.addChat(
        player,
        'Admin: ::tp <place|x z [p]> | ::teleto <user> | ::teletome <user> | ::give <itemId> [qty] | ::setlevel <skill> <1..99> | ::max | ::heal | ::god | ::testdeath | ::damage <n> | ::gravestone [expire|settime <sec>|status] | ::spawn <npcId> | ::promote <user> | ::demote <user> | ::quest [id|all] [stage] | ::bots <n>',
        'game'
      );
      return;
    }

    if (cmd === 'spectate' || cmd === 'vanish' || cmd === 'ghost' || cmd === 'spec') {
      const arg = (parts[1] ?? '').toLowerCase();
      const next =
        arg === 'on' || arg === '1' || arg === 'true'
          ? true
          : arg === 'off' || arg === '0' || arg === 'false'
            ? false
            : !player.spectator;
      this.setPlayerSpectator(player, next);
      return;
    }

    if (cmd === 'flyspeed') {
      const spd = Number(parts[1]);
      if (!Number.isFinite(spd)) {
        this.addChat(
          player,
          `Current fly speed: ${player.flySpeed ?? SPECTATOR_DEFAULT_SPEED}x. Usage: ::flyspeed <1..5>`,
          'game'
        );
        return;
      }
      this.handleSpectatorSpeed(player, spd);
      return;
    }

    if (cmd === 'plane') {
      const targetPlane = Number(parts[1]);
      if (!Number.isInteger(targetPlane) || targetPlane < 0 || targetPlane > 2) {
        this.addChat(player, `Current plane: ${player.plane}. Usage: ::plane <0|1|2>`, 'game');
        return;
      }
      const pPlane = targetPlane as Plane;
      const dest = player.spectator
        ? { x: player.x, z: player.z }
        : this.findNearestWalkable(pPlane, player.x, player.z, 12);
      this.teleportPlayer(player, pPlane, dest.x, dest.z);
      this.addChat(player, `Switched to plane ${pPlane} (${dest.x}, ${dest.z}).`, 'game');
      return;
    }

    // While spectating, strictly block ALL mutating admin commands (allow only observation & movement)!
    if (player.spectator && cmd !== 'tp' && cmd !== 'teleto') {
      this.addChat(
        player,
        'Spectator mode is read-only. Type ::spectate or click Exit Spectator to interact.',
        'game'
      );
      return;
    }

    if (cmd === 'sc' || cmd === 'staffchat') {
      const msg = cleaned.slice(cmd.length).trim();
      if (!msg) {
        this.addChat(player, 'Usage: ::sc <message>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'staff_chat', value: msg }, player);
      if (!res.ok) this.addChat(player, res.message, 'game');
      return;
    }

    if (cmd === 'freeze') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::freeze <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'freeze', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'unfreeze') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::unfreeze <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'unfreeze', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'announce' || cmd === 'broadcast') {
      const msg = cleaned.slice(cmd.length).trim();
      if (!msg) {
        this.addChat(player, 'Usage: ::announce <message>', 'game');
        return;
      }
      this.broadcastAnnouncement(msg, player.displayName);
      return;
    }

    if (cmd === 'kick') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::kick <username> [reason]', 'game');
        return;
      }
      const reason = parts.slice(2).join(' ').trim();
      const res = this.executeAdminAction(player.accountId, { action: 'kick', target: targetUser, reason }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'mute') {
      const targetUser = parts[1] ?? '';
      const mins = Number(parts[2] ?? 15);
      if (!targetUser || Number.isNaN(mins)) {
        this.addChat(player, 'Usage: ::mute <username> <minutes>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'mute', target: targetUser, qty: mins }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'unmute') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::unmute <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'unmute', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'ban') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::ban <username> [reason]', 'game');
        return;
      }
      const reason = parts.slice(2).join(' ').trim();
      const res = this.executeAdminAction(player.accountId, { action: 'ban', target: targetUser, reason }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'unban') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::unban <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'unban', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'teleto') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::teleto <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'teleto', target: targetUser }, player);
      this.addChat(player, res.message, 'game');
      return;
    }

    if (cmd === 'teletome') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::teletome <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'teletome', target: targetUser }, player);
      this.addChat(player, res.message, 'game');
      return;
    }

    if (cmd === 'setlevel' || cmd === 'level') {
      const skill = parts[1] ?? '';
      const lvl = Number(parts[2]);
      if (!skill || Number.isNaN(lvl)) {
        this.addChat(player, `Usage: ::setlevel <skill> <1..99> (Skills: ${SKILL_IDS.join(', ')})`, 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'setlevel', value: skill, qty: lvl }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'max') {
      const res = this.executeAdminAction(player.accountId, { action: 'max' }, player);
      this.addChat(player, res.message, 'milestone');
      return;
    }

    if (cmd === 'heal') {
      const res = this.executeAdminAction(player.accountId, { action: 'heal' }, player);
      this.addChat(player, res.message, 'milestone');
      return;
    }

    if (cmd === 'god') {
      const res = this.executeAdminAction(player.accountId, { action: 'god' }, player);
      this.addChat(player, res.message, 'milestone');
      return;
    }

    if (cmd === 'spawn') {
      const npcId = parts[1] ?? '';
      if (!npcId) {
        this.addChat(player, 'Usage: ::spawn <npcTypeId> (e.g. ::spawn goblin or ::spawn king_black_dragon)', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'spawn', value: npcId }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'promote') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::promote <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'promote', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'demote') {
      const targetUser = parts[1] ?? '';
      if (!targetUser) {
        this.addChat(player, 'Usage: ::demote <username>', 'game');
        return;
      }
      const res = this.executeAdminAction(player.accountId, { action: 'demote', target: targetUser }, player);
      this.addChat(player, res.message, res.ok ? 'milestone' : 'game');
      return;
    }

    if (cmd === 'bots') {
      const rawNum = Number(parts[1]);
      if (Number.isNaN(rawNum)) {
        this.addChat(
          player,
          `Current bot count: ${this.botManager.count} (${this.botManager.currentMode}). Usage: ::bots <0..10000> [hotspot]`,
          'game'
        );
        return;
      }
      const modeArg = (parts[2] ?? '').toLowerCase();
      const mode: 'spread' | 'hotspot' = modeArg === 'hotspot' || modeArg === 'ge' ? 'hotspot' : 'spread';
      const nextCount = this.setBotCount(rawNum, mode);
      this.addChat(
        player,
        mode === 'hotspot'
          ? `Crowd bots set to ${nextCount.toLocaleString('en-US')} packed in Grand Exchange HOTSPOT mode!`
          : `Crowd bots set to ${nextCount.toLocaleString('en-US')} across Lumbridge, Varrock, GE, Falador, Edgeville, Draynor, Al Kharid, Port Sarim, Burthorpe & Karamja.`,
        'game'
      );
      return;
    }

    if (cmd === 'tp' || cmd === 'tele' || cmd === 'teleport') {
      const arg1 = (parts[1] ?? '').toLowerCase();
      if (!arg1) {
        this.addChat(
          player,
          'Usage: ::tp <lumbridge|varrock|ge|falador|edgeville|draynor|alkharid|barbarian|portsarim|karamja|crandor|corsair|burthorpe|warriors_guild|taverley|rimmington|ice_mountain|wilderness|lava_maze|red_dragon_isle|mage_bank|mage_bank_cavern|daemonheim|wizards_tower|draynor_manor|draynor_sewers|lumbridge_swamp_caves|melzars_basement|stronghold|camdozaal|essence_mine|obor|bryophyta|elvarg|kbd|giant_mole|taverley_dungeon|barrows|zanaris|jad|fight_cave|graardor|godwars|slayer_tower|air_altar..body_altar|tutorial> or ::tp <x> <z> [plane]',
          'game'
        );
        return;
      }
      const res = this.executeAdminAction(
        player.accountId,
        {
          action: 'tp',
          value: parts.slice(1).join(' '),
        },
        player
      );
      this.addChat(player, res.message, 'game');
      return;
    }

    if (cmd === 'give' || cmd === 'item') {
      const rawId = (parts[1] ?? '').toLowerCase();
      const qty = Math.max(1, Math.min(10_000_000, Number(parts[2] ?? 1) || 1));
      const def = ITEMS_BY_ID[rawId];
      if (!def) {
        this.addChat(player, `Unknown item "${rawId}". Use canonical snake_case ID (e.g. ::give coins 1000 or ::give clue_scroll_beginner 1).`, 'game');
        return;
      }
      const added = this.giveItem(player, def.id, qty);
      this.sendInventory(player);
      this.savePlayerDirty(player, true);
      this.addChat(player, `Spawned ${added}x ${def.name} (${def.id}).`, 'game');
      return;
    }

    if (cmd === 'quest' || cmd === 'quests') {
      const qArg = (parts[1] ?? '').toLowerCase();
      if (!qArg) {
        const summary = QUESTS.map((q) => `${q.id}=${player.quests[q.id] ?? 0}/${q.completeStage}`).join(', ');
        this.addChat(player, `Quests (${player.questPoints} QP): ${summary}`, 'game');
        return;
      }
      if (qArg === 'all') {
        const reset = parts[2] === '0';
        for (const q of QUESTS) {
          player.quests[q.id] = reset ? 0 : q.completeStage;
        }
        this.sendQuests(player);
        this.savePlayerDirty(player, true);
        this.addChat(player, `All ${QUESTS.length} quests set to ${reset ? 'NOT STARTED (0 QP)' : `COMPLETED (${player.questPoints} QP)`}.`, 'game');
        return;
      }
      const qDef = QUESTS_BY_ID[qArg as QuestId];
      if (!qDef) {
        this.addChat(player, `Unknown quest "${qArg}". Valid: ${QUESTS.map((q) => q.id).join(', ')}`, 'game');
        return;
      }
      const nextStage =
        parts[2] !== undefined && !Number.isNaN(Number(parts[2]))
          ? Math.max(0, Math.min(qDef.completeStage, Math.floor(Number(parts[2]))))
          : qDef.completeStage;
      player.quests[qDef.id] = nextStage;
      this.sendQuests(player);
      this.savePlayerDirty(player, true);
      this.addChat(player, `Quest "${qDef.name}" set to stage ${nextStage}/${qDef.completeStage} (${player.questPoints} QP).`, 'game');
      return;
    }

    if (cmd === 'testdeath') {
      if (player.dead) {
        this.addChat(player, 'You are already dead.', 'game');
        return;
      }
      const prevGod = player.godMode;
      player.godMode = false;
      this.handlePlayerDeath(player, null);
      player.godMode = prevGod;
      return;
    }

    if (cmd === 'damage' || cmd === 'dmg') {
      if (player.dead) return;
      const amt = Math.max(1, Math.min(999, Math.floor(Number(parts[1] ?? 10) || 10)));
      const prevGod = player.godMode;
      player.godMode = false;
      player.currentHp = Math.max(0, player.currentHp - amt);
      player.skills.hitpoints.boostedLevel = player.currentHp;
      this.queueHitsplat(
        { targetKind: 0, targetId: player.id, damage: amt, hitType: HitsplatKind.DAMAGE },
        player.plane,
        player.x,
        player.z
      );
      this.sendSkills(player);
      if (player.currentHp <= 0) {
        this.handlePlayerDeath(player, null);
      }
      player.godMode = prevGod;
      return;
    }

    if (cmd === 'gravestone' || cmd === 'gs') {
      const sub = (parts[1] ?? 'status').toLowerCase();
      const gs = player.activeGravestone;
      if (sub === 'expire') {
        if (!gs) {
          this.addChat(player, 'No active gravestone to expire.', 'game');
          return;
        }
        expireGravestoneToDeathOffice(this, player);
        return;
      }
      if (sub === 'settime' || sub === 'time') {
        if (!gs) {
          this.addChat(player, 'No active gravestone.', 'game');
          return;
        }
        const sec = Math.max(1, Math.min(900, Math.floor(Number(parts[2] ?? 5) || 5)));
        gs.remainingSeconds = sec;
        player.gravestoneTickAccum = 0;
        savePlayerDeathState(this, player);
        syncPlayerGravestone(this, player);
        this.addChat(
          player,
          `Gravestone timer set to ${formatGravestoneTime(sec)} (${gs.regionName} ${gs.x},${gs.z}).`,
          'game'
        );
        return;
      }
      if (!gs) {
        this.addChat(
          player,
          `No active gravestone. Death's Office holds ${player.deathOfficeItems?.length ?? 0} item(s), Coffer: ${(player.deathCofferGp ?? 0).toLocaleString()} gp.`,
          'game'
        );
      } else {
        this.addChat(
          player,
          `Gravestone in ${gs.regionName} (${gs.x}, ${gs.z}, p${gs.plane}): ${gs.itemCount} item(s), ${formatGravestoneTime(gs.remainingSeconds)} left, fee ${gs.totalFeeGp.toLocaleString()} gp.`,
          'game'
        );
      }
      return;
    }

    this.addChat(player, 'Unknown command.', 'game');
  }

  // ============================================================================
  // SCHEDULED PROJECTILE IMPACTS & PLAYER DEATH
  // ============================================================================

  private processScheduledImpacts(): void {
    if (this.scheduledImpacts.length === 0) return;

    let writeIdx = 0;
    for (let i = 0; i < this.scheduledImpacts.length; i++) {
      const imp = this.scheduledImpacts[i];
      if (imp.impactTick > this.tick) {
        this.scheduledImpacts[writeIdx++] = imp;
        continue;
      }

      if (imp.targetKind === 'npc') {
        const npc = this.npcs.get(imp.targetId);
        const attacker = imp.attackerKind === 'player' ? this.players.get(imp.attackerId) : undefined;

        if (!npc || npc.dead) {
          imp.onLand?.();
          continue;
        }

        if (imp.splashed) {
          this.broadcastSfx(npc.plane, npc.x, npc.z, 'magic_splash', 12);
          this.queueProjectile({
            srcX: npc.x,
            srcZ: npc.z,
            dstX: npc.x,
            dstZ: npc.z,
            plane: npc.plane,
            kind: 12, // ProjectileKind.SPLASH
            ticks: 1,
          });
        } else {
          const applied = Math.min(npc.hp, Math.max(0, imp.damage));
          npc.hp = Math.max(0, npc.hp - applied);
          npc.inCombatUntilTick = this.tick + 16;
          this.queueHitsplat(
            {
              targetKind: 1,
              targetId: npc.id,
              damage: applied,
              hitType: applied === 0 ? HitsplatKind.MISS : imp.hitType,
            },
            npc.plane,
            npc.x,
            npc.z
          );
          if (attacker) {
            const prevDmg = npc.damageContributors.get(attacker.id) ?? 0;
            npc.damageContributors.set(attacker.id, prevDmg + Math.max(1, applied));
            if (npc.combatTargetPlayerId === null) {
              npc.combatTargetPlayerId = attacker.id;
            }
          }
        }

        if (attacker && imp.xpAwards) {
          for (const award of imp.xpAwards) {
            if (award.xp > 0) this.grantXp(attacker, award.skill, award.xp);
          }
        }

        if (imp.arrowItemId && imp.dropArrowX !== undefined && imp.dropArrowZ !== undefined) {
          this.addGroundItem(imp.arrowItemId, 1, imp.plane, imp.dropArrowX, imp.dropArrowZ, {
            ownerPlayerId: attacker?.id ?? null,
          });
        }

        imp.onLand?.();

        if (npc.hp <= 0 && !npc.dead) {
          npc.dead = true;
          npc.hp = 0;
          npc.combatTargetPlayerId = null;
          npc.respawnAtTick = npc.temporary
            ? this.tick + 4
            : this.tick + npc.archetype.respawnTicks;
          this.playNpcAnim(npc, 'death', 3);

          // Determine highest damage contributor for OSRS drop credit
          let killer = attacker;
          let bestDmg = -1;
          for (const [pid, dmg] of npc.damageContributors) {
            const candidate = this.players.get(pid);
            if (candidate && dmg > bestDmg) {
              bestDmg = dmg;
              killer = candidate;
            }
          }
          npc.damageContributors.clear();
          if (killer) {
            this.systems.onNpcKilled(this, killer, npc);
          }
        }
      } else {
        // Target is a Player
        const target = this.players.get(imp.targetId);
        if (!target || target.dead || target.spectator) {
          imp.onLand?.();
          continue;
        }
        // Drop stale in-flight NPC projectiles if the player already climbed/teleported out of that zone!
        if (imp.attackerKind === 'npc') {
          const srcNpc = this.npcs.get(imp.attackerId);
          if (
            srcNpc &&
            (srcNpc.plane !== target.plane ||
              Math.max(Math.abs(srcNpc.x - target.x), Math.abs(srcNpc.z - target.z)) > 32)
          ) {
            imp.onLand?.();
            continue;
          }
        }
        target.inCombatUntilTick = this.tick + 16;
        target.lastAttackedAtTick = this.tick;
        if (imp.attackerKind === 'npc') {
          target.lastAttackerNpcId = imp.attackerId;
        } else if (imp.attackerKind === 'player') {
          target.lastAttackerPlayerId = imp.attackerId;
          // Authentic PvP auto-retaliate when struck by another player's ranged/magic attack
          if (target.autoRetaliate && !target.combatTargetKind) {
            const attacker = this.players.get(imp.attackerId);
            if (attacker && !attacker.dead && attacker.plane === target.plane) {
              target.combatTargetKind = 'player';
              target.combatTargetId = attacker.id;
            }
          }
        }
        if (imp.splashed) {
          this.broadcastSfx(target.plane, target.x, target.z, 'magic_splash', 12);
        } else {
          const applied = target.godMode ? 0 : Math.min(target.currentHp, Math.max(0, imp.damage));
          target.currentHp = Math.max(0, target.currentHp - applied);
          target.skills.hitpoints.boostedLevel = target.currentHp;
          if (imp.attackerKind === 'player') {
            this.recordPvpDamage(target, imp.attackerId, applied);
          }
          this.queueHitsplat(
            {
              targetKind: 0,
              targetId: target.id,
              damage: applied,
              hitType: applied === 0 ? HitsplatKind.MISS : imp.hitType,
            },
            target.plane,
            target.x,
            target.z
          );
        }
        imp.onLand?.();
        if (target.currentHp <= 0 && !target.dead) {
          const killerId =
            imp.attackerKind === 'player'
              ? imp.attackerId
              : (this.getTopPvpKiller(target)?.id ?? null);
          this.handlePlayerDeath(target, killerId);
        }
      }
    }
    this.scheduledImpacts.length = writeIdx;
  }

  /**
   * Unified authoritative player death entrypoint (used for projectile/magic/PvP & melee kills).
   * Delegates directly to server/systems combat.ts:startPlayerDeath via systems.onPlayerDeath when wired!
   */
  handlePlayerDeath(player: ServerPlayer, killerPlayerId: number | null = null): void {
    if (player.dead) return;
    this.dismissOpenModals(player);
    this.playerOccupancy.decrement(player.plane, player.x, player.z);
    clearPlayerPath(player);
    this.clearLastPathKey(player.id);

    const resolvedKillerId =
      killerPlayerId ?? this.getTopPvpKiller(player)?.id ?? null;

    if (this.systems.onPlayerDeath) {
      this.systems.onPlayerDeath(this, player, resolvedKillerId);
      player.pvpDamageContributors.clear();
      return;
    }

    // Consistent fallback (mirrors combat.ts:startPlayerDeath if onPlayerDeath isn't hooked yet)
    const skulled = this.isSkulled(player);
    const keepCount = (skulled ? 0 : 3) + (player.activePrayers.includes('protect_item') ? 1 : 0);
    const killer = resolvedKillerId ? this.players.get(resolvedKillerId) : undefined;
    const lootOwnerId = killer && killer.id !== player.id ? killer.id : player.id;
    const inWildy = getWildernessLevel(player.x, player.z, player.plane) > 0;
    const publicTicks = killer && killer.id !== player.id ? 100 : inWildy ? 100 : 200;

    player.dead = true;
    player.deathTick = this.tick + 4;
    player.currentHp = 0;
    player.skills.hitpoints.boostedLevel = 0;
    player.activeSkilling = null;
    player.pendingInteraction = null;
    player.combatTargetKind = null;
    player.combatTargetId = null;
    player.lastAttackerNpcId = null;
    player.lastAttackerPlayerId = null;
    player.activePrayers = [];
    player.pvpDamageContributors.clear();
    this.playPlayerAnim(player, 'death', 4);
    this.addChat(player, 'Oh dear, you are dead!', 'alert');
    if (killer && killer.id !== player.id) {
      this.addChat(killer, `You have defeated ${player.displayName}!`, 'game');
    }
    this.sendSfx(player, 'player_death');

    if (player.tutorialStep >= 25 && !player.ephemeral) {
      const untradeables: ItemStack[] = [];
      const dropCandidates: { itemId: string; qty: number; noted?: boolean; value: number }[] = [];
      const pushStack = (s: ItemStack | null | undefined) => {
        if (!s || s.qty <= 0) return;
        const def = ITEMS_BY_ID[s.itemId];
        const value = def?.value ?? 0;
        if (def && !def.tradeable) {
          untradeables.push({ itemId: s.itemId, qty: s.qty, noted: s.noted });
          return;
        }
        if (def?.stackable || s.noted) {
          dropCandidates.push({ itemId: s.itemId, qty: s.qty, noted: s.noted, value });
        } else {
          const count = Math.min(INVENTORY_SIZE, Math.max(1, Math.floor(s.qty)));
          for (let k = 0; k < count; k++) {
            dropCandidates.push({ itemId: s.itemId, qty: 1, value });
          }
        }
      };
      for (let i = 0; i < INVENTORY_SIZE; i++) {
        pushStack(player.inventory[i]);
        player.inventory[i] = null;
      }
      for (const slot of Object.keys(player.equipment) as EquipmentSlot[]) {
        pushStack(player.equipment[slot]);
        delete player.equipment[slot];
      }
      dropCandidates.sort((a, b) => b.value - a.value);
      const kept: ItemStack[] = [...untradeables];
      const dropped: { itemId: string; qty: number; noted?: boolean }[] = [];
      let rem = keepCount;
      for (const c of dropCandidates) {
        if (rem > 0) {
          kept.push({ itemId: c.itemId, qty: 1, noted: c.noted });
          rem--;
          if (c.qty > 1) dropped.push({ itemId: c.itemId, qty: c.qty - 1, noted: c.noted });
        } else {
          dropped.push({ itemId: c.itemId, qty: c.qty, noted: c.noted });
        }
      }
      for (const k of kept) {
        this.giveItem(player, k.itemId, k.qty, { noted: k.noted, dropIfFull: true });
      }
      this.addGroundItem('bones', 1, player.plane, player.x, player.z, {
        ownerPlayerId: lootOwnerId,
        publicTicks,
        despawnTicks: 300,
      });
      for (const d of dropped) {
        this.addGroundItem(d.itemId, d.qty, player.plane, player.x, player.z, {
          ownerPlayerId: lootOwnerId,
          noted: d.noted,
          publicTicks,
          despawnTicks: 300,
        });
      }
      for (const st of Object.values(player.skills)) {
        st.boostedLevel = st.level;
      }
      player.skills.hitpoints.boostedLevel = 0;
      this.recalcWeight(player);
      this.sendInventory(player);
      this.sendEquipment(player);
      this.sendSkills(player);
      this.savePlayerDirty(player, true);
    }
  }

  private respawnPlayer(player: ServerPlayer): void {
    const wasDead = player.dead;
    // Stage 2 of authentic OSRS death: strip lost gear & spawn 3D Gravestone / PvP loot on the death tile
    // AT THE EXACT TICK the collapsed body vanishes and teleports to Lumbridge!
    if (wasDead) {
      finalizePlayerDeath(this, player);
    }
    player.dead = false;
    player.currentHp = player.skills.hitpoints.level;
    player.skills.hitpoints.boostedLevel = player.currentHp;
    player.currentPrayer = player.skills.prayer.level;
    player.skills.prayer.boostedLevel = player.currentPrayer;
    player.runEnergy = 10_000;
    player.specialEnergy = 100;
    player.stunUntilTick = 0;
    player.bindUntilTick = 0;
    player.skullUntilTick = 0;
    player.teleblockedUntilTick = 0;
    player.inCombatUntilTick = 0;
    player.lastAttackerNpcId = null;
    player.lastAttackerPlayerId = null;
    player.pvpDamageContributors.clear();
    player.animId = 'idle';
    const dest = player.tutorialStep < 25 ? TUTORIAL_SPAWN : LUMBRIDGE_SPAWN;
    if (wasDead) {
      this.playerOccupancy.increment(player.plane, player.x, player.z);
    }
    this.teleportPlayer(player, dest.plane, dest.x, dest.z);
    this.sendPrayers(player);
    this.sendSkills(player);
    this.savePlayerDirty(player, true);
  }

  // ============================================================================
  // PHASE 6: WORLD TIMERS (O(active timers) — ZERO full 10k/door scans!)
  // ============================================================================

  private tickWorldTimers(): void {
    // 1. Ground items public transition & despawn (ONLY expiring items, skipping permanent world spawns!)
    if (this.expiringGroundItems.size > 0) {
      for (const gid of this.expiringGroundItems) {
        const g = this.groundItems.get(gid);
        if (!g) {
          this.expiringGroundItems.delete(gid);
          continue;
        }
        if (g.ownerPlayerId !== null && this.tick >= g.publicAtTick) {
          const prevOwner = g.ownerPlayerId;
          g.ownerPlayerId = null;
          const ownedSet = this.privateGroundItemsByOwner.get(prevOwner);
          if (ownedSet) {
            ownedSet.delete(g);
            if (ownedSet.size === 0) this.privateGroundItemsByOwner.delete(prevOwner);
          }
        }
        if (this.tick >= g.despawnAtTick) {
          this.removeGroundItem(g.id);
        }
      }
    }

    // 2. Respawn taken world ground spawns
    if (this.pendingWorldRespawns.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.pendingWorldRespawns.length; i++) {
        const p = this.pendingWorldRespawns[i];
        if (this.tick >= p.respawnAtTick) {
          const gs = this.worldSpawnsById.get(p.worldSpawnId);
          if (gs) {
            this.addGroundItem(gs.itemId, gs.qty, gs.plane, gs.x, gs.z, {
              ownerPlayerId: null,
              publicTicks: 0,
              despawnTicks: Number.MAX_SAFE_INTEGER,
              worldSpawnId: gs.id,
            });
          }
        } else {
          this.pendingWorldRespawns[writeIdx++] = p;
        }
      }
      this.pendingWorldRespawns.length = writeIdx;
    }

    // 3. Expire player-lit fires -> turn into Ashes!
    for (const fire of this.fires.values()) {
      if (this.tick >= fire.expiresAtTick) {
        this.fires.delete(fire.id);
        this.firesByTileKey.delete(this.tileKey(fire.plane, fire.x, fire.z));
        setTileFire(this.map, fire.plane, fire.x, fire.z, false);
        this.tickObjectDeltas.push({
          objectId: fire.id,
          state: ObjectDeltaState.FIRE_DESPAWN,
          plane: fire.plane,
          x: fire.x,
          z: fire.z,
        });
        this.addGroundItem('ashes', 1, fire.plane, fire.x, fire.z, {
          ownerPlayerId: null,
          publicTicks: 0,
          despawnTicks: 200,
        });
      }
    }

    // 4. Respawn depleted trees, rocks, market stalls, close open trapdoors
    for (const [objectId, st] of this.objectStates) {
      if (st.respawnAtTick > 0 && this.tick >= st.respawnAtTick) {
        const obj = this.map.objectsById.get(objectId);
        const restoredState =
          obj?.category === 'trapdoor' ? ObjectDeltaState.CLOSED : ObjectDeltaState.NORMAL;
        this.objectStates.delete(objectId);
        if (obj) {
          this.tickObjectDeltas.push({
            objectId,
            state: restoredState,
            plane: obj.plane,
            x: obj.x,
            z: obj.z,
          });
        }
      }
    }

    // 5. Auto-close doors after 500 ticks (ONLY open doors, not thousands of closed doors!)
    if (this.openAutoCloseDoors.size > 0) {
      for (const wallId of this.openAutoCloseDoors) {
        const door = this.doors.get(wallId);
        if (!door || door.autoCloseAtTick <= 0) {
          this.openAutoCloseDoors.delete(wallId);
          continue;
        }
        if (this.tick >= door.autoCloseAtTick) {
          door.autoCloseAtTick = 0;
          this.openAutoCloseDoors.delete(wallId);
          if (door.open !== door.defaultOpen) {
            this.toggleDoor(door.wallId, door.defaultOpen, 0);
          }
        }
      }
    }
  }

  // ============================================================================
  // PHASE 8: ZERO-GC SPATIAL BINARY S2C_TICK BROADCAST
  // ============================================================================

  private buildVisibleEquip(equip: EquipmentMap): Partial<Record<EquipmentSlot, number>> {
    const out: Partial<Record<EquipmentSlot, number>> = {};
    for (let i = 0; i < VISIBLE_EQUIP_SLOTS.length; i++) {
      const slot = VISIBLE_EQUIP_SLOTS[i];
      const stack = equip[slot];
      if (stack) {
        const numId = ITEMS_BY_ID[stack.itemId]?.numericId;
        if (numId) out[slot] = numId;
      }
    }
    return out;
  }

  private getOrBuildMetaSlab(player: ServerPlayer): Uint8Array {
    if (
      player.metaSlab !== null &&
      this.metaSlabVersionById[player.id] === player.metaVersion
    ) {
      return player.metaSlab;
    }
    const visibleEquip = this.buildVisibleEquip(player.equipment);
    this.visibleEquipCache.set(player.id, visibleEquip);
    const slab = encodeSinglePlayerMetaSlab({
      id: player.id,
      metaVersion: player.metaVersion,
      name: player.displayName,
      appearance: player.appearance,
      visibleEquip,
      isAdmin: Boolean(player.isAdmin),
    });
    player.metaSlab = slab;
    this.ensurePlayerArrayCapacity(player.id);
    this.metaSlabVersionById[player.id] = player.metaVersion;
    return slab;
  }

  private getOrUpdateNpcPublic(n: ServerNpc): NpcPublicState {
    const tick = this.tick;
    let pub = this.npcPublicCache.get(n.id);
    if (!pub) {
      pub = {
        id: n.id,
        typeIndex: n.typeIndex,
        typeId: n.typeId,
        plane: n.plane,
        prevX: n.prevX,
        prevZ: n.prevZ,
        x: n.x,
        z: n.z,
        facing: n.facing,
        animId: n.animId,
        hp: n.hp,
        maxHp: n.maxHp,
        inCombat: tick < n.inCombatUntilTick,
        sheared: n.sheared,
        dead: n.dead,
      };
      this.npcPublicCache.set(n.id, pub);
      if (n.id < this.npcPublicTickById.length) this.npcPublicTickById[n.id] = tick;
      return pub;
    }
    if (n.id < this.npcPublicTickById.length && this.npcPublicTickById[n.id] === tick) {
      return pub;
    }
    pub.plane = n.plane;
    pub.prevX = n.prevX;
    pub.prevZ = n.prevZ;
    pub.x = n.x;
    pub.z = n.z;
    pub.facing = n.facing;
    pub.animId = n.animId;
    pub.hp = n.hp;
    pub.maxHp = n.maxHp;
    pub.inCombat = tick < n.inCombatUntilTick;
    pub.sheared = n.sheared;
    pub.dead = n.dead;
    if (n.id < this.npcPublicTickById.length) this.npcPublicTickById[n.id] = tick;
    return pub;
  }

  private broadcastTickFrames(tickDurationMs: number): void {
    const totalOnlineCount = this.players.size;
    const visibleOnlineCount = this.getVisibleOnlineCount();
    const tick = this.tick;
    const prof = this.profileTicks;
    const t8a0 = prof ? performance.now() : 0;

    this.broadcastStepA(tick, tickDurationMs, visibleOnlineCount, totalOnlineCount);
    const t8b0 = prof ? performance.now() : 0;
    if (this.activeSectorKeys.length === 0) return;

    this.broadcastStepBC(tick);
    const t8d0 = prof ? performance.now() : 0;

    if (this.tickMetaDirtyPlayers.length > 0) {
      this.broadcastStepD();
    }
    if (prof && totalOnlineCount >= 5000) {
      const t8end = performance.now();
      console.log(
        `  [P8 tick=${tick} sec=${this.activeSectorKeys.length} chats=${this.tickSectorChats.size}] ` +
          `stepA=${(t8b0 - t8a0).toFixed(2)}ms stepBC=${(t8d0 - t8b0).toFixed(2)}ms stepD=${(t8end - t8d0).toFixed(2)}ms`
      );
    }
  }

  private broadcastStepA(
    tick: number,
    tickDurationMs: number,
    visibleOnlineCount: number,
    totalOnlineCount: number
  ): void {
    // Reset occupied sector viewer array (reusing array instances for zero-GC)
    const connBySec = this.connectedPlayersBySector;
    for (let i = 0; i < this.activeSectorKeys.length; i++) {
      const list = connBySec[this.activeSectorKeys[i]];
      if (list) list.length = 0;
    }
    this.activeSectorKeys.length = 0;

    const selfSlab = this.selfTickSlabs[tick & 1];
    const tickMsTenths = Math.min(65535, Math.round(tickDurationMs * 10));
    const visibleOnlineClamped = Math.min(65535, visibleOnlineCount);
    const slabLimit = selfSlab.byteLength - 64;
    let selfSlabOff = 0;
    const pubFn = this.publishTopicFn;
    const metaVerById = this.metaSlabVersionById;
    const hasAnyPriv = this.privateGroundItemsByOwner.size > 0;
    const hasAnyWorldDeltas = this.playersNeedingWorldDeltas.size > 0;
    const pList = this.playersList;

    for (let pi = 0; pi < pList.length; pi++) {
      const p = pList[pi];
      if (!p.spectator && metaVerById[p.id] !== 0 && metaVerById[p.id] !== p.metaVersion) {
        this.tickMetaDirtyPlayers.push(p);
      }
      if (p.isBot || !p.ws) continue;

      if (p.sectorKey < 0) {
        this.updatePlayerSector(p);
      }
      const secKey = p.sectorKey;
      let viewers = connBySec[secKey];
      if (!viewers) {
        viewers = [];
        connBySec[secKey] = viewers;
      }
      if (viewers.length === 0) {
        this.activeSectorKeys.push(secKey);
      }
      viewers.push(p);

      const hasPriv = hasAnyPriv && this.privateGroundItemsByOwner.has(p.id);
      const needsDeltas = hasAnyWorldDeltas && this.playersNeedingWorldDeltas.has(p.id);
      const hasXp = p.pendingXpDrops.length > 0;
      const hasSelfHits = p.pendingSelfHitsplats.length > 0;
      const viewerOnlineCount = p.isAdmin ? totalOnlineCount : visibleOnlineCount;

      // ULTRA-FAST DIRECT IN-SLAB STEADY-STATE v4 S2C_SELF_TICK WRITER (ZERO DataView, FTL-compiled!)
      // Non-admin normal players stay 100% on the FTL fast-slab receiving visibleOnlineCount!
      if (
        pubFn &&
        p.personalTopic &&
        !p.spectator &&
        !(p.isAdmin && this.spectatorCount > 0) &&
        !hasPriv &&
        !needsDeltas &&
        !hasXp &&
        !hasSelfHits &&
        selfSlabOff <= slabLimit
      ) {
        const startOff = selfSlabOff;
        selfSlabOff = writeFastSelfTickToSlab(
          selfSlab,
          startOff,
          tick,
          tickMsTenths,
          visibleOnlineClamped,
          this.multiCombatLut,
          p
        );
        pubFn(p.personalTopic, selfSlab.subarray(startOff, selfSlabOff));
        continue;
      }

      selfSlabOff = this.sendSlowSelfTick(
        p,
        tick,
        tickDurationMs,
        viewerOnlineCount,
        hasPriv,
        needsDeltas,
        hasXp,
        hasSelfHits,
        selfSlab,
        selfSlabOff
      );
    }
  }

  private sendSlowSelfTick(
    p: ServerPlayer,
    tick: number,
    tickDurationMs: number,
    onlineCount: number,
    hasPriv: boolean,
    needsDeltas: boolean,
    hasXp: boolean,
    hasSelfHits: boolean,
    selfSlab: Uint8Array,
    selfSlabOff: number
  ): number {
    const selfTick = this.selfTickScratch;
    const selfVitals = this.selfVitalsScratch;
    selfTick.tick = tick;
    selfTick.tickDurationMs = tickDurationMs;
    selfTick.onlineCount = onlineCount;
    selfTick.self = selfVitals;

    selfVitals.plane = p.plane;
    selfVitals.hp = p.currentHp;
    selfVitals.maxHp = p.skills.hitpoints.level;
    selfVitals.prayer = p.currentPrayer;
    selfVitals.maxPrayer = p.skills.prayer.level;
    selfVitals.runEnergy = p.runEnergy;
    selfVitals.specEnergy = p.specialEnergy;
    selfVitals.runEnabled = p.runEnabled;
    selfVitals.specArmed = p.specArmed;
    selfVitals.inCombat = tick < p.inCombatUntilTick;
    selfVitals.stunned = tick < p.stunUntilTick;
    selfVitals.skulled = tick < p.skullUntilTick;
    selfVitals.multiCombat = this.isMultiCombat(p.plane, p.x, p.z);
    selfVitals.isAdmin = Boolean(p.isAdmin);
    selfVitals.spectator = Boolean(p.spectator);
    selfVitals.flyY = p.spectator ? (p.flyY ?? 0) : undefined;
    selfVitals.flySpeed = p.spectator ? (p.flySpeed ?? SPECTATOR_DEFAULT_SPEED) : undefined;
    selfVitals.wildernessLevel =
      p.plane === 0 && p.z < WILDERNESS_DITCH_Z ? getWildernessLevel(p.x, p.z, p.plane) : 0;

    selfTick.selfId = p.id;
    selfTick.x = p.x;
    selfTick.z = p.z;
    selfTick.prevX = p.prevX;
    selfTick.prevZ = p.prevZ;
    selfTick.midX = p.midX;
    selfTick.midZ = p.midZ;
    selfTick.ran = p.ran;
    selfTick.facing = p.facing;
    selfTick.animId = p.animId;
    selfTick.animSeq = p.animSeq;
    selfTick.combatLevel = p.combatLevel;
    selfTick.dead = p.dead;
    selfTick.overheadPrayer =
      p.activePrayers.length === 0 ? 0 : getActiveOverheadPrayerIcon(p.activePrayers);
    selfTick.metaVersion = p.metaVersion;
    selfTick.xpDrops = p.pendingXpDrops;
    selfTick.selfHitsplats = p.pendingSelfHitsplats;

    this.selfPrivateGroundOut.length = 0;
    if (hasPriv) {
      const privSet = this.privateGroundItemsByOwner.get(p.id);
      if (privSet && privSet.size > 0) {
        for (const g of privSet) {
          if (
            g.plane === p.plane &&
            Math.abs(g.x - p.x) <= AOI_RADIUS &&
            Math.abs(g.z - p.z) <= AOI_RADIUS
          ) {
            this.selfPrivateGroundOut.push(g);
            if (this.selfPrivateGroundOut.length >= MAX_VISIBLE_GROUND) break;
          }
        }
      }
    }
    selfTick.privateGroundItems = this.selfPrivateGroundOut;

    if (needsDeltas) {
      this.playersNeedingWorldDeltas.delete(p.id);
      this.selfPersonalDeltasOut.length = 0;
      this.appendCurrentWorldStateDeltas(p.plane, this.selfPersonalDeltasOut);
      selfTick.personalObjectDeltas = this.selfPersonalDeltasOut;
    } else {
      selfTick.personalObjectDeltas = undefined;
    }

    const selfBytes = encodeSelfTickBinary(selfTick, false);
    const pubFn = this.publishTopicFn;
    if (pubFn && p.personalTopic) {
      const len = selfBytes.byteLength;
      if (selfSlabOff + len <= selfSlab.byteLength) {
        selfSlab.set(selfBytes, selfSlabOff);
        const view = selfSlab.subarray(selfSlabOff, selfSlabOff + len);
        selfSlabOff += len;
        pubFn(p.personalTopic, view);
      } else {
        pubFn(p.personalTopic, new Uint8Array(selfBytes));
      }
    } else if (p.ws && p.ws.readyState === 1) {
      try {
        p.ws.send(selfBytes, false);
      } catch {
        // ignore closed socket
      }
    }

    if (hasXp) p.pendingXpDrops.length = 0;
    if (hasSelfHits) p.pendingSelfHitsplats.length = 0;
    return selfSlabOff;
  }

  private broadcastStepBC(tick: number): void {
    const connBySec = this.connectedPlayersBySector;
    // STEP B: Encode ONE S2C_SECTOR_TICK (v3) per occupied 16x16 sector (1 encode for all 10k hotspot players!)
    // and publish via Bun native Zig/uWS server.publish()!
    const sectorAoi = AOI_RADIUS + (SECTOR_SIZE >> 1); // 24 + 8 = 32 tiles covers full AOI from any edge of 16x16 sector
    const hasHits = this.tickSectorHitsplats.size > 0;
    const hasProj = this.tickSectorProjectiles.size > 0;
    const hasOverheads = this.tickSectorOverheads.size > 0;
    const hasChats = this.tickSectorChats.size > 0;
    const hasDeltas = this.tickObjectDeltas.length > 0;

    const sectorTick = this.sectorTickScratch;
    sectorTick.tick = tick;
    sectorTick.players = this.sectorPlayersOut;
    sectorTick.npcs = this.sectorNpcsOut;
    sectorTick.groundItems = this.sectorGroundOut;
    sectorTick.objectDeltas = this.sectorDeltasOut;
    sectorTick.hitsplats = this.sectorHitsOut;
    sectorTick.projectiles = this.sectorProjOut;
    sectorTick.overheadChats = this.sectorOverheadsOut;

    const hasGroundItems = this.groundItems.size > 0;
    for (let sIdx = 0; sIdx < this.activeSectorKeys.length; sIdx++) {
      const secKey = this.activeSectorKeys[sIdx];
      const vp = ((secKey / SECTORS_PER_PLANE) | 0) as Plane;
      const planeBase = vp * SECTORS_PER_PLANE;
      const rem = secKey - planeBase;
      const sz = (rem / SECTORS_PER_AXIS) | 0;
      const sx = rem - sz * SECTORS_PER_AXIS;
      const cellCenterX = (sx << SECTOR_SHIFT) + (SECTOR_SIZE >> 1);
      const cellCenterZ = (sz << SECTOR_SHIFT) + (SECTOR_SIZE >> 1);
      const topic = getSectorTopic(secKey);

      // 1. Bounded O(1) visible players (<= 96, rotating sample in 10k hotspots!)
      const nearbyP = this.playerSpatial.queryRadiusCapped(
        vp,
        cellCenterX,
        cellCenterZ,
        sectorAoi,
        MAX_VISIBLE_PLAYERS,
        this.nearbyPlayersScratch,
        tick * 7
      );
      this.sectorPlayersOut.length = 0;
      for (let i = 0; i < nearbyP.length; i++) {
        const p = nearbyP[i];
        const slot = this.sectorPlayerPool[i];
        slot.id = p.id;
        slot.plane = p.plane;
        slot.x = p.x;
        slot.z = p.z;
        slot.prevX = p.prevX;
        slot.prevZ = p.prevZ;
        slot.midX = p.midX;
        slot.midZ = p.midZ;
        slot.ran = p.ran;
        slot.facing = p.facing;
        slot.animId = p.animId;
        slot.animSeq = p.animSeq;
        slot.combatLevel = p.combatLevel;
        slot.hp = p.currentHp;
        slot.maxHp = p.skills.hitpoints.level;
        slot.inCombat = tick < p.inCombatUntilTick;
        slot.stunned = tick < p.stunUntilTick;
        slot.dead = p.dead;
        slot.overheadPrayer =
          p.activePrayers.length === 0 ? 0 : getActiveOverheadPrayerIcon(p.activePrayers);
        slot.skulled = tick < p.skullUntilTick;
        slot.isAdmin = Boolean(p.isAdmin);
        slot.metaVersion = p.metaVersion;
        this.sectorPlayersOut.push(slot);
      }

      // 2. Bounded NPCs (<= 64)
      const nearbyN = this.npcSpatial.queryRadiusCapped(
        vp,
        cellCenterX,
        cellCenterZ,
        sectorAoi,
        MAX_VISIBLE_NPCS,
        this.nearbyNpcsScratch,
        0
      );
      this.sectorNpcsOut.length = 0;
      for (let i = 0; i < nearbyN.length; i++) {
        const n = nearbyN[i];
        if (
          n.dead &&
          (n.temporary
            ? tick >= n.respawnAtTick
            : tick > n.respawnAtTick - n.archetype.respawnTicks + 4)
        ) {
          continue;
        }
        this.sectorNpcsOut.push(this.getOrUpdateNpcPublic(n));
      }

      // 3. Bounded public ground items (<= 48; private drops are sent in S2C_SELF_TICK!)
      this.sectorGroundOut.length = 0;
      if (hasGroundItems) {
        const nearbyG = this.groundSpatial.queryRadiusCapped(
          vp,
          cellCenterX,
          cellCenterZ,
          sectorAoi,
          MAX_VISIBLE_GROUND * 2,
          this.nearbyGroundScratch,
          0
        );
        for (let i = 0; i < nearbyG.length; i++) {
          const g = nearbyG[i];
          if (g.ownerPlayerId !== null) continue;
          this.sectorGroundOut.push(g);
          if (this.sectorGroundOut.length >= MAX_VISIBLE_GROUND) break;
        }
      }

      // 4. Plane object deltas (doors, fires, depleted trees/rocks)
      this.sectorDeltasOut.length = 0;
      if (hasDeltas) {
        for (let i = 0; i < this.tickObjectDeltas.length; i++) {
          const d = this.tickObjectDeltas[i];
          if (d.plane === vp) this.sectorDeltasOut.push(d);
        }
      }

      // 5. Spatially-bucketed 3x3 neighboring sector events (strictly O(1) <= 9 Map lookups!)
      this.sectorHitsOut.length = 0;
      this.sectorProjOut.length = 0;
      this.sectorOverheadsOut.length = 0;
      this.sectorChatsOut.length = 0;

      if (hasHits || hasProj || hasOverheads || hasChats) {
        const minSx = sx > 0 ? sx - 1 : 0;
        const maxSx = sx < SECTORS_PER_AXIS - 1 ? sx + 1 : SECTORS_PER_AXIS - 1;
        const minSz = sz > 0 ? sz - 1 : 0;
        const maxSz = sz < SECTORS_PER_AXIS - 1 ? sz + 1 : SECTORS_PER_AXIS - 1;

        for (let nz = minSz; nz <= maxSz; nz++) {
          const rowBase = planeBase + nz * SECTORS_PER_AXIS;
          for (let nx = minSx; nx <= maxSx; nx++) {
            const nKey = rowBase + nx;
            if (hasHits && this.sectorHitsOut.length < MAX_SECTOR_HITSPLATS) {
              const b = this.tickSectorHitsplats.get(nKey);
              if (b) {
                for (let i = 0; i < b.length && this.sectorHitsOut.length < MAX_SECTOR_HITSPLATS; i++) {
                  this.sectorHitsOut.push(b[i]);
                }
              }
            }
            if (hasProj && this.sectorProjOut.length < MAX_SECTOR_PROJECTILES) {
              const b = this.tickSectorProjectiles.get(nKey);
              if (b) {
                for (let i = 0; i < b.length && this.sectorProjOut.length < MAX_SECTOR_PROJECTILES; i++) {
                  this.sectorProjOut.push(b[i]);
                }
              }
            }
            if (hasOverheads && this.sectorOverheadsOut.length < MAX_SECTOR_OVERHEADS) {
              const b = this.tickSectorOverheads.get(nKey);
              if (b) {
                for (
                  let i = 0;
                  i < b.length && this.sectorOverheadsOut.length < MAX_SECTOR_OVERHEADS;
                  i++
                ) {
                  this.sectorOverheadsOut.push(b[i]);
                }
              }
            }
            if (hasChats && this.sectorChatsOut.length < MAX_SECTOR_PUBLIC_CHATS) {
              const b = this.tickSectorChats.get(nKey);
              if (b) {
                for (
                  let i = 0;
                  i < b.length && this.sectorChatsOut.length < MAX_SECTOR_PUBLIC_CHATS;
                  i++
                ) {
                  this.sectorChatsOut.push(b[i]);
                }
              }
            }
          }
        }
      }

      sectorTick.sectorKey = secKey;
      const sectorBytes = encodeSectorTickBinary(sectorTick);

      if (this.publishTopicFn) {
        this.publishTopicFn(topic, sectorBytes);
      } else {
        const viewers = connBySec[secKey]!;
        for (let v = 0; v < viewers.length; v++) {
          try {
            viewers[v].ws!.send(sectorBytes, false);
          } catch {
            // ignore
          }
        }
      }

      // STEP C: Single pub/sub public_chat_batch JSON for all viewers in this sector (0 O(K^2) fan-out!)
      if (this.sectorChatsOut.length > 0) {
        const chatPayload = JSON.stringify({
          t: 'public_chat_batch',
          items: this.sectorChatsOut,
        } satisfies S2CMessage);
        if (this.publishTopicFn) {
          this.publishTopicFn(topic, chatPayload);
        } else {
          const viewers = connBySec[secKey]!;
          for (let v = 0; v < viewers.length; v++) {
            try {
              viewers[v].ws!.send(chatPayload, false);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  }

  private broadcastStepD(): void {
    const connBySec = this.connectedPlayersBySector;
    // STEP D: Broadcast updated v5 S2C_PLAYER_META slabs for any equip/makeover changes this tick!
    this.metaDirtyBySector.clear();
    for (let i = 0; i < this.tickMetaDirtyPlayers.length; i++) {
      const p = this.tickMetaDirtyPlayers[i];
      if (!this.players.has(p.id)) continue;
      if (p.metaSlab !== null && this.metaSlabVersionById[p.id] === p.metaVersion) continue;
      const slab = this.getOrBuildMetaSlab(p);
      const sKey = getSectorKey(p.plane, p.x, p.z);
      let list = this.metaDirtyBySector.get(sKey);
      if (!list) {
        list = [];
        this.metaDirtyBySector.set(sKey, list);
      }
      if (list.length < 16) list.push(slab);
    }
    for (const [sKey, slabs] of this.metaDirtyBySector) {
      const metaBytes = encodePlayerMetaBatchFromSlabs(slabs, true);
      if (this.publishTopicFn) {
        this.publishTopicFn(getSectorTopic(sKey), metaBytes);
      } else {
        const viewers = connBySec[sKey];
        if (viewers) {
          for (let v = 0; v < viewers.length; v++) {
            try {
              viewers[v].ws!.send(metaBytes, false);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  }

  private appendCurrentWorldStateDeltas(plane: Plane, out: ObjectDeltaEvent[]): void {
    for (const door of this.doors.values()) {
      if (door.open !== door.defaultOpen) {
        const w = this.map.wallsById.get(door.wallId);
        if (w && w.plane === plane) {
          out.push({
            objectId: w.id,
            state: door.open ? ObjectDeltaState.OPEN : ObjectDeltaState.CLOSED,
            plane: w.plane,
            x: w.x,
            z: w.z,
          });
        }
      }
    }
    for (const [objId, st] of this.objectStates) {
      const obj = this.map.objectsById.get(objId);
      if (obj && obj.plane === plane) {
        out.push({ objectId: objId, state: st.state, plane: obj.plane, x: obj.x, z: obj.z });
      }
    }
    for (const fire of this.fires.values()) {
      if (fire.plane === plane) {
        out.push({
          objectId: fire.id,
          state: ObjectDeltaState.FIRE_SPAWN,
          plane: fire.plane,
          x: fire.x,
          z: fire.z,
        });
      }
    }
  }

  /**
   * Time-sliced SQLite WAL persistence: saves at most `maxCount` dirty real accounts per tick
   * (100 players * ~0.025ms = ~2.5ms/tick) PLUS staggered 1/50th sweep for gameplay-set `player.dirty`.
   */
  private flushDirtyPlayersSlice(maxCount: number): void {
    // Staggered sweep catches any real player where server/systems/* set `player.dirty = true` directly
    if (this.playersByAccountId.size > 0) {
      if (this.dirtySweepCursor >= this.dirtySweepIds.length) {
        this.dirtySweepIds.length = 0;
        for (const p of this.playersByAccountId.values()) {
          this.dirtySweepIds.push(p.id);
        }
        this.dirtySweepCursor = 0;
      }
      const sweepCount = Math.max(1, Math.ceil(this.dirtySweepIds.length / DIRTY_SWEEP_STRIDE));
      const end = Math.min(this.dirtySweepIds.length, this.dirtySweepCursor + sweepCount);
      for (let i = this.dirtySweepCursor; i < end; i++) {
        const p = this.players.get(this.dirtySweepIds[i]);
        if (p && p.dirty && !p.ephemeral && !p.isBot && p.accountId > 0) {
          this.dirtySaveQueue.add(p);
        }
      }
      this.dirtySweepCursor = end;
    }

    if (this.dirtySaveQueue.size === 0) return;

    this.dirtySaveScratch.length = 0;
    for (const p of this.dirtySaveQueue) {
      this.dirtySaveQueue.delete(p);
      if (p.dirty && !p.ephemeral && !p.isBot && p.accountId > 0) {
        this.dirtySaveScratch.push(p);
        if (this.dirtySaveScratch.length >= maxCount) break;
      }
    }
    if (this.dirtySaveScratch.length > 0) {
      this.db.savePlayersBatch(this.dirtySaveScratch, this.tick);
      this.sqliteFlushCount++;
      this.sqliteSavedPlayersCount += this.dirtySaveScratch.length;
    }
  }

  private flushDirtyPlayers(): void {
    const batch: ServerPlayer[] = [];
    for (const p of this.playersByAccountId.values()) {
      if (p.dirty && !p.ephemeral && !p.isBot && p.accountId > 0) {
        batch.push(p);
      }
    }
    this.dirtySaveQueue.clear();
    if (batch.length > 0) {
      this.db.savePlayersBatch(batch, this.tick);
    }
  }

  // ============================================================================
  // WORLDHOST API IMPLEMENTATION
  // ============================================================================

  private sendRawJson(ws: PlayerSocket, msg: S2CMessage): void {
    if (ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(msg), false);
    } catch {
      // ignore closed socket
    }
  }

  sendJson(player: ServerPlayer, msg: S2CMessage): void {
    if (player.isBot) return;
    // Track player anchor whenever an interactive world modal opens so walking >4 tiles or teleporting auto-closes it
    if (
      msg.t === 'bank_open' ||
      msg.t === 'shop_open' ||
      msg.t === 'smithing_open' ||
      msg.t === 'tanning_open' ||
      msg.t === 'canoe_open' ||
      msg.t === 'jewellery_open' ||
      msg.t === 'stronghold_quiz_open' ||
      msg.t === 'makeover_salon_open' ||
      (msg.t === 'ge_state' && player.geOpen) ||
      (msg.t === 'makex_prompt' && msg.prompt !== null) ||
      (msg.t === 'dialogue' && msg.dialogue !== null) ||
      (msg.t === 'climb_prompt' && msg.prompt !== null)
    ) {
      this.modalAnchorByPlayer.set(player.id, {
        plane: player.plane,
        x: player.x,
        z: player.z,
      });
    } else if (
      msg.t === 'modal_close' ||
      ((msg.t === 'bank_close' ||
        msg.t === 'shop_close' ||
        (msg.t === 'makex_prompt' && msg.prompt === null) ||
        (msg.t === 'dialogue' && msg.dialogue === null) ||
        (msg.t === 'climb_prompt' && msg.prompt === null)) &&
        !player.bankOpen &&
        player.openShopId === null &&
        !player.geOpen &&
        player.activeDialogue === null &&
        player.activeClimbPrompt === null &&
        player.pendingMakeX === null)
    ) {
      this.modalAnchorByPlayer.delete(player.id);
    }
    if (!player.ws) return;
    const serialized = JSON.stringify(msg);
    if (msg.t === 'ge_search_results' && this.activeGeSearchCacheKey !== null) {
      if (this.geSearchJsonCache.size >= 256) {
        this.geSearchJsonCache.clear();
      }
      this.geSearchJsonCache.set(this.activeGeSearchCacheKey, {
        tick: this.tick,
        json: serialized,
      });
    }
    if (this.publishTopicFn && player.personalTopic && player.ws.readyState === 1) {
      this.publishTopicFn(player.personalTopic, serialized);
      return;
    }
    if (player.ws.readyState === 1) {
      try {
        player.ws.send(serialized, false);
      } catch {
        // ignore closed socket
      }
    }
  }

  addChat(
    player: ServerPlayer,
    text: string,
    channel: ChatMessageEvent['channel'] = 'game',
    from?: string,
    fromPlayerId?: number,
    isAdmin?: boolean
  ): void {
    if (player.isBot || !player.ws) return;
    this.sendJson(player, {
      t: 'chat',
      msg: {
        channel,
        from,
        fromPlayerId,
        ...(isAdmin ? { isAdmin: true } : {}),
        text,
        ts: Date.now(),
      },
    });
  }

  private sendSerialized(player: ServerPlayer, serialized: string): void {
    if (!player.ws) return;
    if (this.publishTopicFn && player.personalTopic) {
      this.publishTopicFn(player.personalTopic, serialized);
      return;
    }
    if (player.ws.readyState === 1) {
      try {
        player.ws.send(serialized, false);
      } catch {
        // ignore closed socket
      }
    }
  }

  sendSfx(player: ServerPlayer, sound: string, x?: number, z?: number): void {
    if (player.isBot || !player.ws) return;
    this.sendSerialized(
      player,
      `{"t":"sfx","sound":${JSON.stringify(sound)},"x":${x ?? player.x},"z":${z ?? player.z}}`
    );
  }

  broadcastSfx(plane: Plane, x: number, z: number, sound: string, radius = 12): void {
    // Sector-capped pub/sub SFX broadcast: O(1) even in a 10,000-player melee hotspot!
    const secKey = getSectorKey(plane, x, z);
    const secCount = this.tickSectorSfxCount.get(secKey) ?? 0;
    if (secCount >= MAX_SECTOR_SFX) return;
    this.tickSectorSfxCount.set(secKey, secCount + 1);

    const payload = `{"t":"sfx","sound":${JSON.stringify(sound)},"x":${x},"z":${z}}`;
    if (this.publishTopicFn) {
      this.publishTopicFn(getSectorTopic(secKey), payload);
      return;
    }

    // Fallback when running unit tests without Bun.serve publisher
    if (this.tickBystanderSfxCount >= 12) return;
    this.tickBystanderSfxCount++;
    const nearby = this.playerSpatial.queryRadiusCapped(
      plane,
      x,
      z,
      radius,
      48,
      this.nearbyPlayersScratch,
      this.tick
    );
    for (let i = 0; i < nearby.length; i++) {
      const p = nearby[i];
      if (!p.isBot && p.ws && p.ws.readyState === 1) {
        try {
          p.ws.send(payload, false);
        } catch {
          // ignore
        }
      }
    }
  }

  sendSkills(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.SKILLS | DirtyFlag.STATE);
    if (player.isBot || !player.ws) return;
    this.sendSerialized(
      player,
      JSON.stringify({
        t: 'skills_sync',
        skills: player.skills,
        combatLevel: player.combatLevel,
        totalLevel: player.totalLevel,
      })
    );
  }

  sendInventory(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.INVENTORY);
    if (player.isBot || !player.ws) return;
    this.sendSerialized(
      player,
      JSON.stringify({
        t: 'inventory_sync',
        inventory: player.inventory,
        weightKg: player.weightKg,
      })
    );
  }

  sendEquipment(player: ServerPlayer): void {
    this.visibleEquipCache.delete(player.id);
    player.metaVersion = (player.metaVersion + 1) & 0xffff || 1;
    player.metaSlab = null;
    this.tickMetaDirtyPlayers.push(player);
    this.markDirty(player, DirtyFlag.EQUIPMENT | DirtyFlag.STATE);
    if (player.isBot || !player.ws) return;
    this.sendSerialized(
      player,
      JSON.stringify({
        t: 'equipment_sync',
        equipment: player.equipment,
        weightKg: player.weightKg,
        combatStyle: player.combatStyle,
      })
    );
  }

  sendPrayers(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.STATE);
    if (player.isBot || !player.ws) return;
    const prayersJson =
      player.activePrayers.length === 0 ? '[]' : JSON.stringify(player.activePrayers);
    this.sendSerialized(
      player,
      `{"t":"prayers_sync","activePrayers":${prayersJson},"currentPrayer":${player.currentPrayer}}`
    );
  }

  sendQuests(player: ServerPlayer): void {
    player.questPoints = getTotalQuestPoints(player.quests);
    this.markDirty(player, DirtyFlag.QUESTS);
    this.sendJson(player, {
      t: 'quests_sync',
      quests: player.quests,
      questPoints: player.questPoints,
    });
  }

  sendBank(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.BANK);
    this.sendJson(player, { t: 'bank_open', bank: player.bank });
  }

  sendTutorialState(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.STATE);
    const hintArrow =
      this.systems.getHintArrow?.(player) ?? getTutorialHintArrow(player.tutorialStep);
    this.sendJson(player, {
      t: 'tutorial_sync',
      step: player.tutorialStep,
      hintArrow,
      needsMakeover: player.tutorialStep === 0 && !player.makeoverDone,
    });
  }

  sendFriends(player: ServerPlayer): void {
    this.markDirty(player, DirtyFlag.FRIENDS);
    const viewerIsAdmin = this.isAdminPlayer(player);
    const friends: FriendEntry[] = player.friends.map((username) => {
      const found = this.playersByUsernameLower.get(username.toLowerCase());
      const online = Boolean(found && !found.isBot && (!found.spectator || viewerIsAdmin));
      return { username, online, world: online ? 'World 1' : undefined };
    });
    this.sendJson(player, { t: 'friends_sync', friends, ignores: player.ignores });
  }

  private buildFullPlayerSync(player: ServerPlayer): FullPlayerSyncPayload {
    const viewerIsAdmin = this.isAdminPlayer(player);
    const friends: FriendEntry[] = player.friends.map((username) => {
      const found = this.playersByUsernameLower.get(username.toLowerCase());
      const online = Boolean(found && !found.isBot && (!found.spectator || viewerIsAdmin));
      return { username, online, world: online ? 'World 1' : undefined };
    });
    return {
      playerId: player.id,
      username: player.username,
      displayName: player.displayName,
      rights: player.rights,
      isAdmin: Boolean(player.isAdmin),
      x: player.x,
      z: player.z,
      plane: player.plane,
      tutorialStep: player.tutorialStep,
      hintArrow:
        this.systems.getHintArrow?.(player) ?? getTutorialHintArrow(player.tutorialStep),
      appearance: player.appearance,
      needsMakeover: player.tutorialStep === 0 && !player.makeoverDone,
      skills: player.skills,
      combatLevel: player.combatLevel,
      totalLevel: player.totalLevel,
      currentHp: player.currentHp,
      currentPrayer: player.currentPrayer,
      runEnergy: player.runEnergy,
      runEnabled: player.runEnabled,
      specialEnergy: player.specialEnergy,
      specArmed: player.specArmed,
      autoRetaliate: player.autoRetaliate,
      combatStyle: player.combatStyle,
      autocastSpell: player.autocastSpell,
      activePrayers: player.activePrayers,
      quickPrayers: player.quickPrayers,
      inventory: player.inventory,
      equipment: player.equipment,
      weightKg: player.weightKg,
      quests: player.quests,
      questPoints: player.questPoints,
      friends,
      ignores: player.ignores,
      unlockedTracks: player.unlockedTracks,
      homeTpReadyAt: player.homeTpReadyAt,
      lastLoginAt: player.lastLoginAt,
      onlineCount: viewerIsAdmin ? this.players.size : this.getVisibleOnlineCount(),
      skulled: this.isSkulled(player),
      multiCombat: this.isMultiCombat(player.plane, player.x, player.z),
      ...(player.spectator
        ? {
            spectator: true,
            flyY: player.flyY ?? 0,
            flySpeed: player.flySpeed ?? SPECTATOR_DEFAULT_SPEED,
          }
        : {}),
      ...(player.frozen ? { frozen: true } : {}),
    };
  }

  sendFullSync(player: ServerPlayer): void {
    this.sendJson(player, { t: 'state_sync', state: this.buildFullPlayerSync(player) });
  }

  broadcastGlobal(text: string, channel: ChatMessageEvent['channel'] = 'alert'): void {
    const ts = Date.now();
    for (const p of this.players.values()) {
      if (p.isBot || !p.ws) continue;
      this.sendJson(p, { t: 'chat', msg: { channel, text, ts } });
    }
  }

  getPlayerById(id: number): ServerPlayer | undefined {
    return this.players.get(id);
  }

  getPlayerByUsername(username: string): ServerPlayer | undefined {
    return this.playersByUsernameLower.get(username.trim().toLowerCase());
  }

  getNpcById(id: number): ServerNpc | undefined {
    return this.npcs.get(id);
  }

  hasLivingPlayerAt(plane: Plane, x: number, z: number): boolean {
    return this.playerOccupancy.hasAny(plane, x, z);
  }

  getNearbyPlayers(
    plane: Plane,
    x: number,
    z: number,
    radius = AOI_RADIUS,
    maxCount = 256
  ): ServerPlayer[] {
    return this.playerSpatial.queryRadiusCapped(plane, x, z, radius, maxCount, [], this.tick);
  }

  getNearbyNpcs(plane: Plane, x: number, z: number, radius = AOI_RADIUS): ServerNpc[] {
    return this.npcSpatial.queryRadius(plane, x, z, radius, []);
  }

  getNearbyGroundItems(plane: Plane, x: number, z: number, radius = AOI_RADIUS): ServerGroundItem[] {
    return this.groundSpatial.queryRadius(plane, x, z, radius, []);
  }

  private tileKey(plane: Plane, x: number, z: number): number {
    return plane * PLANE_TILE_COUNT + z * WORLD_SIZE + x;
  }

  getFireAt(plane: Plane, x: number, z: number): ServerFire | undefined {
    return this.firesByTileKey.get(this.tileKey(plane, x, z));
  }

  spawnNpc(
    typeId: string,
    plane: Plane,
    x: number,
    z: number,
    opts?: { temporary?: boolean; ownerPlayerId?: number; despawnTicks?: number; facing?: number }
  ): ServerNpc | null {
    const arch = NPC_BY_TYPE[typeId];
    if (!arch) return null;
    const id = this.nextNpcId++;
    const npc: ServerNpc = {
      id,
      typeId: arch.typeId,
      typeIndex: arch.typeIndex,
      archetype: arch,
      spawnPlane: plane,
      spawnX: x,
      spawnZ: z,
      spawnFacing: opts?.facing ?? 0,
      plane,
      x,
      z,
      prevX: x,
      prevZ: z,
      facing: opts?.facing ?? 0,
      animId: 'idle',
      animUntilTick: 0,
      hp: arch.maxHp,
      maxHp: arch.maxHp,
      currentAttack: arch.attack,
      currentStrength: arch.strength,
      currentDefence: arch.defence,
      combatTargetPlayerId: null,
      damageContributors: new Map(),
      inCombatUntilTick: 0,
      attackDelay: 0,
      bindUntilTick: 0,
      dead: false,
      respawnAtTick: 0,
      sheared: false,
      regrowWoolAtTick: 0,
      temporary: opts?.temporary,
      ownerPlayerId: opts?.ownerPlayerId ?? null,
      despawnAtTick: opts?.despawnTicks ? this.tick + opts.despawnTicks : undefined,
    };
    this.npcs.set(id, npc);
    this.npcSpatial.insert(npc);
    return npc;
  }

  removeNpc(npcId: number): void {
    this.npcs.delete(npcId);
    this.npcSpatial.remove(npcId);
    this.npcPublicCache.delete(npcId);
    if (npcId < this.npcPublicTickById.length) {
      this.npcPublicTickById[npcId] = 0;
    }
  }

  moveNpc(npc: ServerNpc, newX: number, newZ: number, newPlane?: Plane): void {
    npc.prevX = npc.x;
    npc.prevZ = npc.z;
    const dx = newX - npc.x;
    const dz = newZ - npc.z;
    if (dx !== 0 || dz !== 0) {
      npc.facing = computeFacing(dx, dz);
    }
    npc.x = newX;
    npc.z = newZ;
    if (newPlane !== undefined) npc.plane = newPlane;
    this.npcSpatial.update(npc);
  }

  addGroundItem(
    itemId: string,
    qty: number,
    plane: Plane,
    x: number,
    z: number,
    opts?: {
      ownerPlayerId?: number | null;
      noted?: boolean;
      publicTicks?: number;
      despawnTicks?: number;
      worldSpawnId?: number;
    }
  ): ServerGroundItem {
    const def = ITEMS_BY_ID[itemId];
    const safeQty =
      typeof qty === 'number' && Number.isFinite(qty)
        ? Math.max(1, Math.min(MAX_INT32, Math.floor(qty)))
        : 1;
    const noted = Boolean(opts?.noted);
    const owner = opts?.ownerPlayerId === undefined ? null : opts.ownerPlayerId;
    const publicTicks = opts?.publicTicks ?? (owner !== null ? 100 : 0);
    const despawnTicks = opts?.despawnTicks ?? 200;

    // Stack with existing identical ground stack on the same tile if stackable or noted (only when sum <= MAX_INT32!)
    if ((def?.stackable || noted) && opts?.worldSpawnId === undefined) {
      const existing = this.groundSpatial.queryRadius(plane, x, z, 0, []);
      for (const g of existing) {
        if (
          g.itemId === itemId &&
          g.noted === noted &&
          g.ownerPlayerId === owner &&
          g.worldSpawnId === undefined &&
          g.qty + safeQty <= MAX_INT32
        ) {
          g.qty += safeQty;
          g.despawnAtTick = Math.max(g.despawnAtTick, this.tick + despawnTicks);
          return g;
        }
      }
    }

    const item: ServerGroundItem = {
      id: this.nextGroundId++,
      itemId,
      itemNumericId: def?.numericId ?? 1,
      qty: safeQty,
      noted,
      plane,
      x,
      z,
      ownerPlayerId: owner,
      publicAtTick: this.tick + publicTicks,
      despawnAtTick:
        despawnTicks === Number.MAX_SAFE_INTEGER ? Number.MAX_SAFE_INTEGER : this.tick + despawnTicks,
      worldSpawnId: opts?.worldSpawnId,
    };
    this.groundItems.set(item.id, item);
    this.groundSpatial.insert(item);
    if (item.despawnAtTick !== Number.MAX_SAFE_INTEGER) {
      this.expiringGroundItems.add(item.id);
    }
    if (owner !== null) {
      let owned = this.privateGroundItemsByOwner.get(owner);
      if (!owned) {
        owned = new Set();
        this.privateGroundItemsByOwner.set(owner, owned);
      }
      owned.add(item);
    }
    return item;
  }

  removeGroundItem(groundId: number): ServerGroundItem | undefined {
    const existing = this.groundItems.get(groundId);
    if (!existing) return undefined;
    this.groundItems.delete(groundId);
    this.groundSpatial.remove(groundId);
    this.expiringGroundItems.delete(groundId);
    if (existing.ownerPlayerId !== null) {
      const owned = this.privateGroundItemsByOwner.get(existing.ownerPlayerId);
      if (owned) {
        owned.delete(existing);
        if (owned.size === 0) this.privateGroundItemsByOwner.delete(existing.ownerPlayerId);
      }
    }
    return existing;
  }

  spawnFire(
    plane: Plane,
    x: number,
    z: number,
    ownerPlayerId: number,
    durationTicks = 120
  ): ServerFire {
    const tKey = this.tileKey(plane, x, z);
    const existingFire = this.firesByTileKey.get(tKey);
    if (existingFire) {
      existingFire.expiresAtTick = Math.max(existingFire.expiresAtTick, this.tick + durationTicks);
      return existingFire;
    }
    let id = this.nextFireId++;
    if (this.nextFireId > 65500) this.nextFireId = 50001;
    let attempts = 0;
    while (this.fires.has(id) && attempts < 15500) {
      id = this.nextFireId++;
      if (this.nextFireId > 65500) this.nextFireId = 50001;
      attempts++;
    }
    const fire: ServerFire = {
      id,
      plane,
      x,
      z,
      ownerPlayerId,
      expiresAtTick: this.tick + durationTicks,
    };
    this.fires.set(id, fire);
    this.firesByTileKey.set(tKey, fire);
    setTileFire(this.map, plane, x, z, true);
    this.tickObjectDeltas.push({
      objectId: id,
      state: ObjectDeltaState.FIRE_SPAWN,
      plane,
      x,
      z,
    });
    return fire;
  }

  setObjectState(objectId: number, state: ObjectDeltaStateCode, respawnTicks = 0): void {
    const obj = this.map.objectsById.get(objectId);
    if (!obj) return;
    if (state === ObjectDeltaState.NORMAL || (obj.category === 'trapdoor' && state === ObjectDeltaState.CLOSED)) {
      this.objectStates.delete(objectId);
    } else {
      this.objectStates.set(objectId, {
        objectId,
        state,
        respawnAtTick: respawnTicks > 0 ? this.tick + respawnTicks : 0,
      });
    }
    this.tickObjectDeltas.push({
      objectId,
      state,
      plane: obj.plane,
      x: obj.x,
      z: obj.z,
    });
  }

  getObjectState(objectId: number): ObjectDeltaStateCode {
    const st = this.objectStates.get(objectId);
    if (st) return st.state;
    const obj = this.map.objectsById.get(objectId);
    if (obj?.category === 'trapdoor') return ObjectDeltaState.CLOSED;
    return ObjectDeltaState.NORMAL;
  }

  isDoorOpen(wallId: number): boolean {
    const d = this.doors.get(wallId);
    if (d) return d.open;
    const wall = this.map.wallsById.get(wallId);
    return Boolean(wall?.openByDefault);
  }

  toggleDoor(wallId: number, forceOpen?: boolean, autoCloseTicks = 500): boolean {
    const wall = this.map.wallsById.get(wallId);
    if (!wall) return false;
    let st = this.doors.get(wallId);
    if (!st) {
      st = {
        wallId,
        open: Boolean(wall.openByDefault),
        defaultOpen: Boolean(wall.openByDefault),
        autoCloseAtTick: 0,
      };
      this.doors.set(wallId, st);
    }
    const nextOpen = forceOpen !== undefined ? forceOpen : !st.open;
    st.open = nextOpen;
    st.autoCloseAtTick =
      nextOpen !== st.defaultOpen && autoCloseTicks > 0 ? this.tick + autoCloseTicks : 0;
    if (st.autoCloseAtTick > 0) {
      this.openAutoCloseDoors.add(wallId);
    } else {
      this.openAutoCloseDoors.delete(wallId);
    }

    applyDoorState(this.map, wall, nextOpen);
    this.tickObjectDeltas.push({
      objectId: wall.id,
      state: nextOpen ? ObjectDeltaState.OPEN : ObjectDeltaState.CLOSED,
      plane: wall.plane,
      x: wall.x,
      z: wall.z,
    });
    this.broadcastSfx(wall.plane, wall.x, wall.z, nextOpen ? 'door_open' : 'door_close', 10);
    return nextOpen;
  }

  // ============================================================================
  // WILDERNESS SKULL, MULTI-COMBAT vs SINGLE-WAY COMBAT & PVP DAMAGE TRACKING
  // ============================================================================

  isMultiCombat(_plane: Plane, x: number, z: number): boolean {
    const gx = x < 0 ? 0 : x >= WORLD_SIZE ? 255 : x >> 2;
    const gz = z < 0 ? 0 : z >= WORLD_SIZE ? 255 : z >> 2;
    return this.multiCombatLut[(gz << 8) | gx] !== 0;
  }

  applySkull(player: ServerPlayer, durationTicks = SKULL_DURATION_TICKS): void {
    const wasSkulled = this.tick < player.skullUntilTick;
    player.skullUntilTick = Math.max(player.skullUntilTick, this.tick + Math.max(1, durationTicks));
    this.markDirty(player, DirtyFlag.STATE);
    if (!wasSkulled) {
      this.addChat(player, 'You have been skulled for attacking another player!', 'alert');
    }
  }

  isSkulled(player: ServerPlayer): boolean {
    return this.tick < player.skullUntilTick;
  }

  isInSingleCombatWithOther(
    target: ServerPlayer | ServerNpc,
    attackerKind: 'player' | 'npc',
    attackerId: number
  ): boolean {
    if (this.isMultiCombat(target.plane, target.x, target.z)) return false;
    // ServerPlayer check
    if ('accountId' in target) {
      if (this.tick - target.lastAttackedAtTick >= SINGLE_COMBAT_PJ_TICKS) return false;
      if (attackerKind === 'player') {
        if (target.lastAttackerPlayerId !== null && target.lastAttackerPlayerId !== attackerId) {
          return true;
        }
        if (target.lastAttackerPlayerId === null && target.lastAttackerNpcId !== null) {
          return true;
        }
        return false;
      }
      // NPC attacking a player who was recently attacked by a different NPC or player
      if (target.lastAttackerPlayerId !== null) return true;
      if (target.lastAttackerNpcId !== null && target.lastAttackerNpcId !== attackerId) {
        return true;
      }
      return false;
    }
    // ServerNpc check
    if (target.combatTargetPlayerId !== null && this.tick < target.inCombatUntilTick) {
      if (attackerKind === 'player' && target.combatTargetPlayerId !== attackerId) {
        const existing = this.players.get(target.combatTargetPlayerId);
        if (existing && !existing.dead && existing.plane === target.plane) {
          const dist = Math.max(Math.abs(existing.x - target.x), Math.abs(existing.z - target.z));
          if (dist <= 12) return true;
        }
      }
    }
    return false;
  }

  recordPvpDamage(victim: ServerPlayer, attackerPlayerId: number, damage: number): void {
    if (attackerPlayerId === victim.id) return;
    const prev = victim.pvpDamageContributors.get(attackerPlayerId);
    const add = Math.max(1, damage);
    victim.pvpDamageContributors.set(attackerPlayerId, {
      damage: (prev ? prev.damage : 0) + add,
      lastTick: this.tick,
    });
  }

  getTopPvpKiller(victim: ServerPlayer): ServerPlayer | null {
    let bestPlayer: ServerPlayer | null = null;
    let bestDamage = 0;
    const cutoff = this.tick - 100; // Last 60 seconds of PvP combat
    for (const [pid, entry] of victim.pvpDamageContributors) {
      if (entry.lastTick < cutoff) continue;
      const p = this.players.get(pid);
      if (p && !p.dead && entry.damage > bestDamage) {
        bestDamage = entry.damage;
        bestPlayer = p;
      }
    }
    return bestPlayer;
  }

  queueHitsplat(event: HitsplatEvent, plane: Plane, x: number, z: number): void {
    // Always deliver player's own hitsplat in personal S2C_SELF_TICK even in a 10k hotspot!
    if (event.targetKind === 0) {
      const target = this.players.get(event.targetId);
      if (target?.spectator) return;
      if (target && !target.isBot && target.pendingSelfHitsplats.length < 8) {
        target.pendingSelfHitsplats.push(event);
      }
    }
    const secKey = getSectorKey(plane, x, z);
    let bucket = this.tickSectorHitsplats.get(secKey);
    if (!bucket) {
      bucket = [];
      this.tickSectorHitsplats.set(secKey, bucket);
    }
    if (bucket.length < MAX_SECTOR_HITSPLATS) {
      bucket.push(event);
    }
  }

  queueProjectile(event: ProjectileEvent): void {
    const secKey = getSectorKey(event.plane, event.srcX, event.srcZ);
    let bucket = this.tickSectorProjectiles.get(secKey);
    if (!bucket) {
      bucket = [];
      this.tickSectorProjectiles.set(secKey, bucket);
    }
    if (bucket.length < MAX_SECTOR_PROJECTILES) {
      bucket.push(event);
    }
  }

  scheduleProjectileImpact(impact: PendingProjectileImpact): void {
    this.scheduledImpacts.push(impact);
  }

  queueOverhead(event: OverheadChat, plane: Plane, x: number, z: number): void {
    if (event.entityKind === 0 && this.players.get(event.entityId)?.spectator) return;
    const secKey = getSectorKey(plane, x, z);
    let bucket = this.tickSectorOverheads.get(secKey);
    if (!bucket) {
      bucket = [];
      this.tickSectorOverheads.set(secKey, bucket);
    }
    if (bucket.length < MAX_SECTOR_OVERHEADS) {
      bucket.push(event);
    }
  }

  queueXpDrop(player: ServerPlayer, skill: SkillId, xpTenths: number): void {
    if (player.isBot || xpTenths <= 0) return;
    player.pendingXpDrops.push({
      skillIndex: SKILL_TO_INDEX[skill],
      xpTenths: Math.round(xpTenths),
    });
  }

  playPlayerAnim(player: ServerPlayer, animId: AnimId, durationTicks = 2): void {
    // Never allow passive defensive 'block' to erase an active combat swing, special, eat/drink, emote, teleport, or skilling anim!
    if (
      animId === 'block' &&
      this.tick < player.animUntilTick &&
      player.animId !== 'idle' &&
      player.animId !== 'walk' &&
      player.animId !== 'run' &&
      player.animId !== 'block'
    ) {
      return;
    }
    player.animId = animId;
    player.animSeq = (player.animSeq + 1) & 0x3;
    player.animUntilTick = this.tick + Math.max(1, durationTicks);
  }

  playNpcAnim(npc: ServerNpc, animId: AnimId, durationTicks = 2): void {
    // Never overwrite a dying NPC's 'death' animation with walk/idle/attack!
    if (npc.dead && animId !== 'death') return;
    // Never allow a same-tick chase step ('walk') to erase an active boss/monster attack or death clip!
    if (
      animId === 'walk' &&
      (npc.animId === 'death' ||
        (npc.animId.startsWith('attack_') && this.tick < npc.animUntilTick))
    ) {
      return;
    }
    npc.animId = animId;
    npc.animUntilTick = this.tick + Math.max(1, durationTicks);
  }

  faceTile(entity: { x: number; z: number; facing: number }, tx: number, tz: number): void {
    const dx = tx - entity.x;
    const dz = tz - entity.z;
    if (dx !== 0 || dz !== 0) {
      entity.facing = computeFacing(dx, dz);
    }
  }

  queuePathTo(
    player: ServerPlayer,
    tx: number,
    tz: number,
    opts?: {
      adjacent?: boolean;
      cardinalOnly?: boolean;
      targetWidth?: number;
      targetDepth?: number;
    }
  ): boolean {
    const key =
      0x40000000 |
      ((player.plane & 0x3) << 28) |
      ((tx & 0x3ff) << 18) |
      ((tz & 0x3ff) << 8) |
      ((opts?.adjacent ? 1 : 0) << 7) |
      ((opts?.cardinalOnly ? 1 : 0) << 6) |
      (((opts?.targetWidth ?? 1) & 0x7) << 3) |
      ((opts?.targetDepth ?? 1) & 0x7);
    const head = player.pathRef === player.path ? player.pathHead : 0;
    if (
      head < player.path.length &&
      player.id < this.lastPathKeyById.length &&
      this.lastPathKeyById[player.id] === key &&
      mapCanStep(this.map, player.plane, player.x, player.z, player.path[head].x, player.path[head].z)
    ) {
      return true;
    }
    const len = computeAndAssignPlayerPath(this.map, player, tx, tz, opts);
    if (len > 0) {
      this.ensurePlayerArrayCapacity(player.id);
      this.lastPathKeyById[player.id] = key;
    } else {
      this.clearLastPathKey(player.id);
    }
    return len > 0;
  }

  teleportPlayer(
    player: ServerPlayer,
    plane: Plane,
    x: number,
    z: number,
    clearCombat = false
  ): void {
    this.dismissOpenModals(player);
    const prevPlane = player.plane;
    const prevX = player.x;
    const prevZ = player.z;
    const planeChanged = prevPlane !== plane;
    const distMoved = Math.max(Math.abs(x - prevX), Math.abs(z - prevZ));
    const shouldClearCombat = clearCombat || planeChanged || distMoved > 16;

    // Clear active combat state & old-zone NPC aggro immediately on ladder/stair/portal/zone transitions
    // so overhead HP bars and combat timers drop cleanly upon arrival (e.g. Tutorial Cavern -> b4 Bank)!
    if (shouldClearCombat) {
      const oldAttackerNpcId = player.lastAttackerNpcId;
      if (oldAttackerNpcId !== null) {
        const oldNpc = this.npcs.get(oldAttackerNpcId);
        if (oldNpc && oldNpc.combatTargetPlayerId === player.id) {
          oldNpc.combatTargetPlayerId = null;
          oldNpc.inCombatUntilTick = 0;
        }
      }
      const nearbyOldNpcs = this.npcSpatial.queryRadius(
        prevPlane,
        prevX,
        prevZ,
        24,
        this.nearbyNpcsScratch
      );
      for (let i = 0; i < nearbyOldNpcs.length; i++) {
        const npc = nearbyOldNpcs[i];
        if (npc.combatTargetPlayerId === player.id) {
          npc.combatTargetPlayerId = null;
          npc.inCombatUntilTick = 0;
        }
      }
      player.inCombatUntilTick = 0;
      player.lastAttackerNpcId = null;
      player.lastAttackerPlayerId = null;
      player.lastAttackedAtTick = 0;
      player.manualCastSpell = null;
    }

    player.plane = plane;
    player.x = x;
    player.z = z;
    player.prevX = x;
    player.prevZ = z;
    player.midX = x;
    player.midZ = z;
    player.ran = false;
    clearPlayerPath(player);
    this.clearLastPathKey(player.id);
    player.pendingInteraction = null;
    player.activeSkilling = null;
    player.followPlayerId = null;
    player.combatTargetKind = null;
    player.combatTargetId = null;
    if (!player.spectator) {
      this.playerSpatial.update(player);
      if (!player.dead) {
        this.playerOccupancy.move(prevPlane, prevX, prevZ, plane, x, z);
      }
    }
    this.updatePlayerSector(player);
    if (planeChanged) {
      this.playersNeedingWorldDeltas.add(player.id);
    }
    if (player.spectator) {
      this.sendSpectatorState(player);
    }
    this.markDirty(player, DirtyFlag.STATE);
  }

  clearPlayerActions(player: ServerPlayer, keepCombat = false): void {
    const wasHomeTp = player.activeSkilling?.kind === 'home_teleport';
    player.pendingInteraction = null;
    player.activeSkilling = null;
    player.followPlayerId = null;
    if (wasHomeTp) {
      if (
        player.animId === 'home_tp_draw' ||
        player.animId === 'home_tp_read' ||
        player.animId === 'home_tp_rise'
      ) {
        player.animId = 'idle';
        player.animUntilTick = 0;
      }
      this.addChat(player, 'Your Home Teleport was interrupted.', 'game');
    }
    if (!keepCombat) {
      player.combatTargetKind = null;
      player.combatTargetId = null;
      player.manualCastSpell = null;
      if (
        !player.pendingTeleport &&
        (wasHomeTp || INTERRUPTIBLE_PLAYER_ANIMS.has(player.animId))
      ) {
        player.animId = 'idle';
        player.animUntilTick = 0;
      }
    }
    this.dismissOpenModals(player);
  }

  canStep(plane: Plane, x1: number, z1: number, x2: number, z2: number): boolean {
    return mapCanStep(this.map, plane, x1, z1, x2, z2);
  }

  canNpcStep(plane: Plane, x: number, z: number, dx: number, dz: number, size: number): boolean {
    return mapCanNpcStep(this.map, plane, x, z, dx, dz, size);
  }

  hasLineOfSight(plane: Plane, x0: number, z0: number, x1: number, z1: number): boolean {
    return mapHasLineOfSight(this.map, plane, x0, z0, x1, z1);
  }

  grantXp(player: ServerPlayer, skill: SkillId, xp: number): { leveledUp: boolean; newLevel: number } {
    const state = player.skills[skill];
    if (!state || !Number.isFinite(xp) || xp <= 0) return { leveledUp: false, newLevel: state?.level ?? 1 };

    const effectiveRate = this.getActiveBonusMultiplier('xp_boost', skill);
    const rawTenths = Math.round(xp * 10 * effectiveRate);
    // Authentic Tutorial Island XP cap: skills cap at Level 3 (275 XP) until graduating (except Hitpoints)
    const maxTenths =
      player.tutorialStep < 25 && skill !== 'hitpoints' ? 2750 : MAX_XP * 10;

    const prevTenths = state.xpTenths;
    const nextTenths = Math.min(maxTenths, prevTenths + rawTenths);
    const actualAdded = nextTenths - prevTenths;

    if (actualAdded <= 0) {
      return { leveledUp: false, newLevel: state.level };
    }

    state.xpTenths = nextTenths;
    this.queueXpDrop(player, skill, actualAdded);

    const oldLevel = state.level;
    const newLevel = levelForXp(Math.floor(state.xpTenths / 10));
    let leveledUp = false;

    if (newLevel > oldLevel) {
      leveledUp = true;
      const gain = newLevel - oldLevel;
      state.level = newLevel;
      state.boostedLevel = Math.max(state.boostedLevel + gain, newLevel);
      if (skill === 'hitpoints') {
        player.currentHp = Math.min(newLevel, player.currentHp + gain);
      } else if (skill === 'prayer') {
        player.currentPrayer = Math.min(newLevel, player.currentPrayer + gain);
      }
      player.combatLevel = combatLevel(player.skills);
      player.totalLevel = totalLevel(player.skills);
      this.sendJson(player, {
        t: 'level_up',
        skill,
        newLevel,
        combatLevel: player.combatLevel,
      });
      this.addChat(
        player,
        `Congratulations, you just advanced a ${skill.charAt(0).toUpperCase() + skill.slice(1)} level! Your ${skill} level is now ${newLevel}.`,
        'milestone'
      );
      this.sendSfx(player, 'level_up');
    }

    player.dirty = true;
    this.sendSkills(player);
    return { leveledUp, newLevel };
  }

  recalcWeight(player: ServerPlayer): number {
    let total = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const s = player.inventory[i];
      if (!s || s.noted) continue;
      const def = ITEMS_BY_ID[s.itemId];
      if (def) total += def.weightKg;
    }
    for (const s of Object.values(player.equipment)) {
      if (!s) continue;
      const def = ITEMS_BY_ID[s.itemId];
      if (def) total += def.weightKg;
    }
    player.weightKg = Math.round(total * 10) / 10;
    return player.weightKg;
  }

  giveItem(
    player: ServerPlayer,
    itemId: string,
    qty = 1,
    opts?: { noted?: boolean; dropIfFull?: boolean }
  ): number {
    const def = ITEMS_BY_ID[itemId];
    if (!def || !Number.isSafeInteger(qty) || qty <= 0 || qty > MAX_INT32) return 0;

    const noted = Boolean(opts?.noted && def.noteable && !def.stackable);
    const stacks = def.stackable || noted;
    let added = 0;

    if (stacks) {
      // Find existing stack first (strictly single stack per stackable/noted item — never duplicate at MAX_INT32!)
      let foundExistingStack = false;
      for (let i = 0; i < INVENTORY_SIZE; i++) {
        const s = player.inventory[i];
        if (s && s.itemId === itemId && Boolean(s.noted) === noted) {
          foundExistingStack = true;
          const room = MAX_INT32 - s.qty;
          const addNow = Math.max(0, Math.min(room, qty));
          s.qty += addNow;
          added = addNow;
          break;
        }
      }
      if (!foundExistingStack) {
        const empty = player.inventory.indexOf(null);
        if (empty !== -1) {
          player.inventory[empty] = noted ? { itemId, qty, noted: true } : { itemId, qty };
          added = qty;
        }
      }
    } else {
      for (let i = 0; i < INVENTORY_SIZE && added < qty; i++) {
        if (player.inventory[i] === null) {
          player.inventory[i] = { itemId, qty: 1 };
          added++;
        }
      }
    }

    const remainder = qty - added;
    if (remainder > 0 && opts?.dropIfFull) {
      this.addGroundItem(itemId, remainder, player.plane, player.x, player.z, {
        ownerPlayerId: player.id,
        noted,
      });
    }

    if (added > 0) {
      this.recalcWeight(player);
      player.dirty = true;
      this.sendInventory(player);
    }
    return added;
  }

  removeItem(
    player: ServerPlayer,
    itemId: string,
    qty = 1,
    opts?: { noted?: boolean; slot?: number }
  ): number {
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > MAX_INT32) return 0;
    const matchNoted = opts?.noted;
    let removed = 0;

    const takeFromSlot = (idx: number) => {
      const s = player.inventory[idx];
      if (!s || s.itemId !== itemId) return;
      if (matchNoted !== undefined && Boolean(s.noted) !== matchNoted) return;
      const take = Math.min(s.qty, qty - removed);
      s.qty -= take;
      removed += take;
      if (s.qty <= 0) {
        player.inventory[idx] = null;
      }
    };

    if (opts?.slot !== undefined && opts.slot >= 0 && opts.slot < INVENTORY_SIZE) {
      takeFromSlot(opts.slot);
    }
    for (let i = 0; i < INVENTORY_SIZE && removed < qty; i++) {
      takeFromSlot(i);
    }

    if (removed > 0) {
      this.recalcWeight(player);
      player.dirty = true;
      this.sendInventory(player);
    }
    return removed;
  }

  countItem(player: ServerPlayer, itemId: string, opts?: { includeNoted?: boolean }): number {
    const includeNoted = Boolean(opts?.includeNoted);
    let total = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const s = player.inventory[i];
      if (!s || s.itemId !== itemId) continue;
      if (!includeNoted && s.noted) continue;
      total += s.qty;
    }
    return total;
  }

  freeInventorySlots(player: ServerPlayer): number {
    let free = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      if (player.inventory[i] === null) free++;
    }
    return free;
  }

  hasSpaceFor(
    player: ServerPlayer,
    items: readonly { itemId: string; qty: number; noted?: boolean }[]
  ): boolean {
    let free = this.freeInventorySlots(player);
    const existingQtyByKey = new Map<string, number>();
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const s = player.inventory[i];
      if (s) {
        const key = `${s.itemId}:${s.noted ? 1 : 0}`;
        existingQtyByKey.set(key, (existingQtyByKey.get(key) ?? 0) + s.qty);
      }
    }
    for (const entry of items) {
      const def = ITEMS_BY_ID[entry.itemId];
      if (!def || !Number.isSafeInteger(entry.qty) || entry.qty <= 0 || entry.qty > MAX_INT32) continue;
      const noted = Boolean(entry.noted && def.noteable && !def.stackable);
      if (def.stackable || noted) {
        const key = `${entry.itemId}:${noted ? 1 : 0}`;
        const prevQty = existingQtyByKey.get(key);
        if (prevQty === undefined) {
          free--;
          existingQtyByKey.set(key, entry.qty);
        } else {
          if (prevQty + entry.qty > MAX_INT32) return false;
          existingQtyByKey.set(key, prevQty + entry.qty);
        }
      } else {
        free -= entry.qty;
      }
      if (free < 0) return false;
    }
    return true;
  }

  savePlayerDirty(player: ServerPlayer, immediate = false): void {
    if (player.ephemeral || player.isBot || player.accountId <= 0) return;
    this.markDirty(player, DirtyFlag.ALL);
    if (immediate) {
      this.dirtySaveQueue.delete(player);
      this.db.savePlayer(player, this.tick);
    }
  }

  notifyTutorialEvent(player: ServerPlayer, event: TutorialEvent): void {
    this.systems.onTutorialEvent(this, player, event);
  }

  notifyQuestKill(player: ServerPlayer, npc: ServerNpc): void {
    this.systems.onNpcKilled(this, player, npc);
  }

  getOnlineCount(): number {
    return this.players.size;
  }

  getVisibleOnlineCount(): number {
    return Math.max(0, this.players.size - this.spectatorCount);
  }

  getHumanCount(): number {
    return this.players.size - this.botManager.count;
  }

  getVisibleHumanCount(): number {
    return Math.max(0, this.players.size - this.botManager.count - this.spectatorCount);
  }

  getBotCount(): number {
    return this.botManager.count;
  }

  getMetrics() {
    const sorted = [...this.tickHistory].sort((a, b) => a - b);
    const p95 = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const p99 = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] : 0;
    const mem = process.memoryUsage();
    const visibleHumanCount = this.getVisibleHumanCount();
    const visibleOnlineCount = this.getVisibleOnlineCount();
    const botCount = this.getBotCount();
    return {
      ok: true,
      status: 'ok',
      tick: this.tick,
      tickMs: TICK_MS,
      onlineCount: visibleOnlineCount,
      humanCount: visibleHumanCount,
      botCount,
      npcCount: this.npcs.size,
      groundItemCount: this.groundItems.size,
      fireCount: this.fires.size,
      avgTickMs: this.avgTickMs,
      lastTickMs: this.lastTickMs,
      p95TickMs: Math.round(p95 * 100) / 100,
      p99TickMs: Math.round(p99 * 100) / 100,
      maxTickMs: this.maxTickMs,
      sqliteFlushCount: this.sqliteFlushCount,
      sqliteSavedPlayersCount: this.sqliteSavedPlayersCount,
      memoryRssMb: Math.round((mem.rss / 1048576) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
      runtime: 'bun',
      bunVersion: typeof Bun !== 'undefined' ? Bun.version : 'unknown',
    };
  }
}
