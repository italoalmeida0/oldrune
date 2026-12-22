// Complete 13+ Playable OSRS Skilling Systems
// Woodcutting, Firemaking, Fishing, Cooking, Mining, Smithing (Furnace + Anvil),
// Crafting (Shearing, Spinning, Tanning, Leather, Gems), Fletching,
// Runecrafting, Thieving (Pickpocketing + Stalls), Agility (Lumbridge + Draynor Rooftop),
// Prayer (Bury Bones + Altars), and World Gathering Helpers (Wheat, Mill Lane Mill, Milk, Fountain).
// Owned by world-dev (helper for @server-gameplay).

import {
  COOKING_BY_RAW,
  COOKING_RECIPES,
  CRAFTING_RECIPES,
  FISHING_METHODS,
  MINING_ROCKS,
  RUNECRAFT_ALTARS,
  SMELTING_RECIPES,
  SMITHING_BY_BAR,
  SMITHING_RECIPES,
  WOODCUTTING_TREES,
  getItem,
  type CookingRecipe,
  type CraftingRecipe,
  type MiningRockDef,
  type SmeltingRecipe,
} from '../../shared/items.js';
import {
  calcRunecraftMultiplier,
  osrsSkillingRoll,
  type SkillId,
} from '../../shared/skills.js';
import {
  CollisionFlag,
  DRAYNOR_SPAWN,
  HitsplatKind,
  INVENTORY_SIZE,
  ObjectDeltaState,
  type MakeXOption,
  type Plane,
  type WorldObjectDef,
} from '../../shared/types.js';
import { LUMBRIDGE_ANCHORS } from '../../shared/regions/lumbridge.js';
import { BARBARIAN_EDGEVILLE_ANCHORS } from '../../shared/regions/barbarian_edgeville.js';
import {
  AGILITY_BY_ID,
  getTileIndex,
  isWalkableTile,
} from '../../shared/worldMap.js';
import type { C2SMessage } from '../../shared/protocol.js';
import type {
  ActiveSkillingTask,
  PendingMakeXContext,
  ServerNpc,
  ServerPlayer,
  WorldHost,
} from '../types.js';
import { isPlayerTeleblocked } from './wilderness.js';
import { getBuildingById } from './perfCache.js';
import {
  DEFAULT_INTERACT_REACH,
  findNearestObjectByCategory,
  getInventoryStackHeadroom,
  isNearNpc,
  isNearObject,
  isNearTanner,
  isValidPositiveInt32,
  isValidSlot,
} from './security.js';

// Pre-indexed O(1) recipe lookup maps (shared/items.ts auto-merges all F2P expansion tables with 0 duplicates!)
const ALL_COOKING_RECIPES: readonly CookingRecipe[] = COOKING_RECIPES;
const COOKING_BY_ID = new Map<string, CookingRecipe>(
  ALL_COOKING_RECIPES.map((r) => [r.id, r])
);
const ALL_COOKING_BY_RAW: Record<string, CookingRecipe> = COOKING_BY_RAW;
const ALL_SMELTING_RECIPES: readonly SmeltingRecipe[] = SMELTING_RECIPES;
const SMELTING_BY_ID = new Map<string, SmeltingRecipe>(
  ALL_SMELTING_RECIPES.map((r) => [r.id, r])
);
const ALL_SMITHING_RECIPES = SMITHING_RECIPES;
const SMITHING_BY_ID = new Map(ALL_SMITHING_RECIPES.map((r) => [r.id, r]));
const ALL_CRAFTING_RECIPES: readonly CraftingRecipe[] = CRAFTING_RECIPES;
const CRAFTING_BY_ID = new Map<string, CraftingRecipe>(
  ALL_CRAFTING_RECIPES.map((r) => [r.id, r])
);
const ALL_WOODCUTTING_TREES = WOODCUTTING_TREES;
const ALL_FISHING_METHODS = FISHING_METHODS;
import { isOnTutorialIsland } from './tutorial.js';
import { startPlayerDeath } from './combat.js';
import { schedulePlayerWineFermentation } from './bonus_expansion.js';

// ============================================================================
// CONSTANTS & TABLES
// ============================================================================

interface MarketStallDef {
  reqLevel: number;
  xp: number;
  respawnTicks: number;
  rollLoot: () => string;
}

const MARKET_STALLS: Record<string, MarketStallDef> = {
  bakery: {
    reqLevel: 5,
    xp: 16.0,
    respawnTicks: 4,
    rollLoot: () => {
      const r = Math.random();
      if (r < 0.5) return 'cake';
      if (r < 0.85) return 'bread';
      return 'chocolate_slice';
    },
  },
  tea: {
    reqLevel: 5,
    xp: 16.0,
    respawnTicks: 4,
    rollLoot: () => 'cup_of_tea',
  },
  silk: {
    reqLevel: 20,
    xp: 24.0,
    respawnTicks: 8,
    rollLoot: () => 'silk',
  },
};

const ARROW_FLETCH_TIERS: Record<
  string,
  { outputId: string; reqLevel: number; xpPerArrow: number }
> = {
  bronze_arrowtips: { outputId: 'bronze_arrow', reqLevel: 1, xpPerArrow: 1.3 },
  iron_arrowtips: { outputId: 'iron_arrow', reqLevel: 15, xpPerArrow: 2.5 },
  steel_arrowtips: { outputId: 'steel_arrow', reqLevel: 30, xpPerArrow: 5.0 },
  mithril_arrowtips: { outputId: 'mithril_arrow', reqLevel: 45, xpPerArrow: 7.5 },
  adamant_arrowtips: { outputId: 'adamant_arrow', reqLevel: 60, xpPerArrow: 10.0 },
  rune_arrowtips: { outputId: 'rune_arrow', reqLevel: 75, xpPerArrow: 12.5 },
};

const ANVIL_BAR_ORDER = [
  'bronze_bar',
  'iron_bar',
  'steel_bar',
  'mithril_bar',
  'adamantite_bar',
  'runite_bar',
] as const;

// Authentic OSRS Bronze Smithing level requirements (fixes off-by-1 bronze table errors!)
const AUTHENTIC_BRONZE_SMITH_LEVELS: Record<string, number> = {
  bronze_dagger: 1,
  bronze_axe: 1,
  bronze_mace: 2,
  bronze_med_helm: 3,
  bronze_sword: 4,
  bronze_dart_tip: 4,
  bronze_nails: 4,
  bronze_arrowtips: 5,
  bronze_scimitar: 5,
  bronze_longsword: 6,
  bronze_full_helm: 7,
  bronze_throwing_knife: 7,
  bronze_sq_shield: 8,
  bronze_warhammer: 9,
  bronze_battleaxe: 10,
  bronze_chainbody: 11,
  bronze_kiteshield: 12,
  bronze_2h_sword: 14,
  bronze_platelegs: 16,
  bronze_plateskirt: 16,
  bronze_platebody: 18,
};

function getAuthenticSmithingReqLevel(recipe: {
  outputItemId: string;
  reqLevel: number;
}): number {
  return AUTHENTIC_BRONZE_SMITH_LEVELS[recipe.outputItemId] ?? recipe.reqLevel;
}

const MIND_ALTAR_FALLBACK = {
  id: 'mind',
  name: 'Mind Altar',
  reqLevel: 2,
  xpPerEssence: 5.5,
  runeId: 'mind_rune',
} as const;

function getRunecraftAltarDef(altarId: string) {
  return RUNECRAFT_ALTARS[altarId] ?? MIND_ALTAR_FALLBACK;
}

const WATER_CONTAINER_MAP: Record<string, string> = {
  bucket: 'bucket_of_water',
  jug: 'jug_of_water',
  bowl: 'bowl_of_water',
  vial: 'vial_of_water',
};

const EMPTY_WATER_CONTAINER: Record<string, string> = {
  bucket_of_water: 'bucket',
  jug_of_water: 'jug',
  bowl_of_water: 'bowl',
  vial_of_water: 'vial',
};

function isWaterSourceObject(obj: WorldObjectDef): boolean {
  if (obj.category === 'fountain') return true;
  const n = obj.name.toLowerCase();
  return (
    n.includes('fountain') ||
    n.includes('well') ||
    n.includes('sink') ||
    n.includes('waterpump') ||
    n.includes('water pump')
  );
}

interface JewelleryRecipe {
  id: string;
  barId: 'gold_bar' | 'silver_bar';
  gemId?: string;
  mouldId?: string;
  outputId: string;
  reqLevel: number;
  xp: number;
}

const JEWELLERY_RECIPES: Record<string, JewelleryRecipe> = {
  gold_ring: { id: 'gold_ring', barId: 'gold_bar', mouldId: 'ring_mould', outputId: 'gold_ring', reqLevel: 5, xp: 15 },
  gold_necklace: { id: 'gold_necklace', barId: 'gold_bar', mouldId: 'necklace_mould', outputId: 'gold_necklace', reqLevel: 6, xp: 20 },
  gold_amulet_u: { id: 'gold_amulet_u', barId: 'gold_bar', mouldId: 'amulet_mould', outputId: 'gold_amulet_u', reqLevel: 8, xp: 30 },
  sapphire_ring: { id: 'sapphire_ring', barId: 'gold_bar', gemId: 'sapphire', mouldId: 'ring_mould', outputId: 'sapphire_ring', reqLevel: 20, xp: 40 },
  sapphire_necklace: { id: 'sapphire_necklace', barId: 'gold_bar', gemId: 'sapphire', mouldId: 'necklace_mould', outputId: 'sapphire_necklace', reqLevel: 22, xp: 55 },
  sapphire_amulet_u: { id: 'sapphire_amulet_u', barId: 'gold_bar', gemId: 'sapphire', mouldId: 'amulet_mould', outputId: 'sapphire_amulet_u', reqLevel: 24, xp: 65 },
  emerald_ring: { id: 'emerald_ring', barId: 'gold_bar', gemId: 'emerald', mouldId: 'ring_mould', outputId: 'emerald_ring', reqLevel: 27, xp: 55 },
  emerald_necklace: { id: 'emerald_necklace', barId: 'gold_bar', gemId: 'emerald', mouldId: 'necklace_mould', outputId: 'emerald_necklace', reqLevel: 29, xp: 60 },
  emerald_amulet_u: { id: 'emerald_amulet_u', barId: 'gold_bar', gemId: 'emerald', mouldId: 'amulet_mould', outputId: 'emerald_amulet_u', reqLevel: 31, xp: 70 },
  ruby_ring: { id: 'ruby_ring', barId: 'gold_bar', gemId: 'ruby', mouldId: 'ring_mould', outputId: 'ruby_ring', reqLevel: 34, xp: 70 },
  ruby_necklace: { id: 'ruby_necklace', barId: 'gold_bar', gemId: 'ruby', mouldId: 'necklace_mould', outputId: 'ruby_necklace', reqLevel: 40, xp: 75 },
  ruby_amulet_u: { id: 'ruby_amulet_u', barId: 'gold_bar', gemId: 'ruby', mouldId: 'amulet_mould', outputId: 'ruby_amulet_u', reqLevel: 50, xp: 85 },
  diamond_ring: { id: 'diamond_ring', barId: 'gold_bar', gemId: 'diamond', mouldId: 'ring_mould', outputId: 'diamond_ring', reqLevel: 43, xp: 85 },
  diamond_necklace: { id: 'diamond_necklace', barId: 'gold_bar', gemId: 'diamond', mouldId: 'necklace_mould', outputId: 'diamond_necklace', reqLevel: 56, xp: 90 },
  diamond_amulet_u: { id: 'diamond_amulet_u', barId: 'gold_bar', gemId: 'diamond', mouldId: 'amulet_mould', outputId: 'diamond_amulet_u', reqLevel: 70, xp: 100 },
  tiara: { id: 'tiara', barId: 'silver_bar', mouldId: 'tiara_mould', outputId: 'silver_tiara', reqLevel: 23, xp: 52.5 },
  silver_tiara: { id: 'silver_tiara', barId: 'silver_bar', mouldId: 'tiara_mould', outputId: 'silver_tiara', reqLevel: 23, xp: 52.5 },
  holy_symbol: { id: 'holy_symbol', barId: 'silver_bar', outputId: 'holy_symbol', reqLevel: 16, xp: 50 },
};

const CANOE_STOPS: readonly {
  id: string;
  name: string;
  x: number;
  z: number;
  plane: Plane;
  wildernessOnly?: boolean;
}[] = [
  { id: 'lumbridge', name: 'Lumbridge', ...LUMBRIDGE_ANCHORS.canoeLumbridge },
  { id: 'champions_guild', name: "Champions' Guild", ...LUMBRIDGE_ANCHORS.canoeChampionsGuild },
  { id: 'barbarian_village', name: 'Barbarian Village', ...BARBARIAN_EDGEVILLE_ANCHORS.barbarianCanoe },
  { id: 'edgeville', name: 'Edgeville', ...BARBARIAN_EDGEVILLE_ANCHORS.edgevilleCanoe },
  { id: 'wilderness_pond', name: 'Wilderness Pond (Lvl 35)', x: 345, z: 190, plane: 0, wildernessOnly: true },
];

const CANOE_TIERS: Record<
  'log' | 'dugout' | 'stable' | 'waka',
  { reqLevel: number; xp: number; maxStops: number; canWildy: boolean; label: string }
> = {
  log: { reqLevel: 12, xp: 30, maxStops: 1, canWildy: false, label: 'Log canoe' },
  dugout: { reqLevel: 27, xp: 60, maxStops: 2, canWildy: false, label: 'Dugout canoe' },
  stable: { reqLevel: 42, xp: 90, maxStops: 3, canWildy: false, label: 'Stable dugout canoe' },
  waka: { reqLevel: 57, xp: 150, maxStops: 4, canWildy: true, label: 'Waka canoe' },
};

function isDoricAnvilBlocked(
  world: WorldHost,
  player: ServerPlayer,
  anvil: WorldObjectDef
): boolean {
  const bld = getBuildingById(world.map, anvil.buildingId);
  if (bld && bld.name.toLowerCase().includes('doric')) {
    if ((player.quests.dorics_quest ?? 0) < 2) {
      world.addChat(
        player,
        "You should ask Doric for permission before using his anvils! (Complete Doric's Quest first.)",
        'game'
      );
      return true;
    }
  }
  return false;
}

// ============================================================================
// SHARED SKILLING HELPERS
// ============================================================================

function getSkillLevel(player: ServerPlayer, skill: SkillId): number {
  return Math.max(1, player.skills[skill].boostedLevel);
}

function isBlockedOrStunned(world: WorldHost, player: ServerPlayer): boolean {
  if (player.dead) return true;
  if (world.tick < player.stunUntilTick) {
    world.addChat(player, "You're stunned!", 'game');
    return true;
  }
  return false;
}

function hasTool(world: WorldHost, player: ServerPlayer, itemId: string): boolean {
  if (player.equipment.weapon?.itemId === itemId) return true;
  return world.countItem(player, itemId, { includeNoted: false }) > 0;
}

function findBestAxe(
  player: ServerPlayer
): { mult: number; itemId: string } | 'too_low_level' | null {
  const wcLvl = getSkillLevel(player, 'woodcutting');
  let best: { mult: number; itemId: string } | null = null;
  let foundHigherReq = false;

  const inspect = (itemId: string | undefined) => {
    if (!itemId) return;
    const def = getItem(itemId);
    if (!def?.axeTier) return;
    if (wcLvl >= def.axeTier.wcLevel) {
      if (!best || def.axeTier.mult > best.mult) {
        best = { mult: def.axeTier.mult, itemId: def.id };
      }
    } else {
      foundHigherReq = true;
    }
  };

  inspect(player.equipment.weapon?.itemId);
  for (const slot of player.inventory) {
    if (slot && !slot.noted) inspect(slot.itemId);
  }

  if (best) return best;
  return foundHigherReq ? 'too_low_level' : null;
}

function findBestPickaxe(
  player: ServerPlayer
): { cycleTicks: number; itemId: string } | 'too_low_level' | null {
  const mineLvl = getSkillLevel(player, 'mining');
  let best: { cycleTicks: number; itemId: string } | null = null;
  let foundHigherReq = false;

  const inspect = (itemId: string | undefined) => {
    if (!itemId) return;
    const def = getItem(itemId);
    if (!def?.pickaxeTier) return;
    if (mineLvl >= def.pickaxeTier.miningLevel) {
      if (!best || def.pickaxeTier.cycleTicks < best.cycleTicks) {
        best = { cycleTicks: def.pickaxeTier.cycleTicks, itemId: def.id };
      }
    } else {
      foundHigherReq = true;
    }
  };

  inspect(player.equipment.weapon?.itemId);
  for (const slot of player.inventory) {
    if (slot && !slot.noted) inspect(slot.itemId);
  }

  if (best) return best;
  return foundHigherReq ? 'too_low_level' : null;
}

function rollUncutGem(): string {
  const r = Math.random();
  if (r < 0.5) return 'uncut_sapphire';
  if (r < 0.75) return 'uncut_emerald';
  if (r < 0.93) return 'uncut_ruby';
  return 'uncut_diamond';
}

function maxSmeltQty(
  world: WorldHost,
  player: ServerPlayer,
  recipe: SmeltingRecipe
): number {
  let max = Number.MAX_SAFE_INTEGER;
  for (const inp of recipe.inputs) {
    const owned = world.countItem(player, inp.itemId, { includeNoted: false });
    max = Math.min(max, Math.floor(owned / inp.qty));
  }
  return max === Number.MAX_SAFE_INTEGER ? 0 : max;
}

function openMakeX(
  world: WorldHost,
  player: ServerPlayer,
  ctx: PendingMakeXContext,
  title: string,
  options: MakeXOption[]
): void {
  player.pendingMakeX = ctx;
  world.sendJson(player, {
    t: 'makex_prompt',
    prompt: {
      kind: ctx.kind,
      title,
      options,
    },
  });
}

function stopSkilling(player: ServerPlayer): void {
  player.activeSkilling = null;
}

function dealSkillingDamage(
  world: WorldHost,
  player: ServerPlayer,
  damage: number
): void {
  const dmg = Math.max(0, Math.floor(damage));
  player.currentHp = Math.max(0, player.currentHp - dmg);
  player.skills.hitpoints.boostedLevel = player.currentHp;
  world.queueHitsplat(
    {
      targetKind: 0,
      targetId: player.id,
      damage: dmg,
      hitType: dmg > 0 ? HitsplatKind.DAMAGE : HitsplatKind.MISS,
    },
    player.plane,
    player.x,
    player.z
  );
  world.sendSkills(player);
  player.dirty = true;
  if (player.currentHp <= 0 && !player.dead) {
    startPlayerDeath(world, player);
  }
}

function isNearCoord(
  player: ServerPlayer,
  plane: Plane,
  x: number,
  z: number,
  maxChebyshev = 2
): boolean {
  return (
    player.plane === plane &&
    Math.max(Math.abs(player.x - x), Math.abs(player.z - z)) <= maxChebyshev
  );
}

// ============================================================================
// PUBLIC MODAL OPENERS (ANVIL & TANNING)
// ============================================================================

export function openTanningInterface(world: WorldHost, player: ServerPlayer): void {
  const cowhideCount = world.countItem(player, 'cowhide', { includeNoted: false });
  const coins = world.countItem(player, 'coins', { includeNoted: false });
  world.sendJson(player, {
    t: 'tanning_open',
    cowhideCount,
    coins,
  });
}

export function openAnvilInterface(
  world: WorldHost,
  player: ServerPlayer,
  preferredBarId?: string
): void {
  if (!hasTool(world, player, 'hammer')) {
    world.addChat(player, 'You need a hammer to work the metal with.', 'game');
    return;
  }

  let barItemId: string | undefined;
  if (preferredBarId && SMITHING_BY_BAR[preferredBarId]) {
    if (world.countItem(player, preferredBarId, { includeNoted: false }) > 0) {
      barItemId = preferredBarId;
    }
  }
  if (!barItemId) {
    for (const candidate of ANVIL_BAR_ORDER) {
      if (world.countItem(player, candidate, { includeNoted: false }) > 0) {
        barItemId = candidate;
        break;
      }
    }
  }

  if (!barItemId) {
    world.addChat(
      player,
      'You need metal bars in your inventory to smith at an anvil.',
      'game'
    );
    return;
  }

  const barCount = world.countItem(player, barItemId, { includeNoted: false });
  world.sendJson(player, {
    t: 'smithing_open',
    barItemId,
    barCount,
    smithingLevel: getSkillLevel(player, 'smithing'),
  });
}

// ============================================================================
// COOKING & SMELTING START HELPERS
// ============================================================================

function startCookingTask(
  world: WorldHost,
  player: ServerPlayer,
  recipe: CookingRecipe,
  qty: number,
  opts: {
    objectId?: number;
    fireId?: number;
    isRange: boolean;
    isCookOMatic: boolean;
    targetX?: number;
    targetZ?: number;
    targetPlane?: Plane;
  }
): void {
  const cookLvl = getSkillLevel(player, 'cooking');
  if (cookLvl < recipe.reqLevel) {
    world.addChat(
      player,
      `You need a Cooking level of ${recipe.reqLevel} to cook that.`,
      'game'
    );
    return;
  }
  if (recipe.rangeOnly && !opts.isRange) {
    world.addChat(player, 'You can only bake that on a cooking range.', 'game');
    return;
  }
  const owned = world.countItem(player, recipe.rawItemId, { includeNoted: false });
  const count = Math.min(Math.max(1, qty), owned);
  if (count <= 0) {
    world.addChat(player, "You don't have any of that left to cook.", 'game');
    return;
  }

  if (opts.targetX !== undefined && opts.targetZ !== undefined) {
    world.faceTile(player, opts.targetX, opts.targetZ);
  }
  world.playPlayerAnim(player, 'cook', 4);
  world.sendSfx(player, 'cook_sizzle', player.x, player.z);
  player.activeSkilling = {
    kind: 'cooking',
    nextTick: world.tick + 4,
    objectId: opts.objectId,
    fireId: opts.fireId,
    recipeId: recipe.id,
    remainingQty: count,
    targetX: opts.targetX,
    targetZ: opts.targetZ,
    targetPlane: opts.targetPlane ?? player.plane,
    meta: {
      isRange: opts.isRange,
      isCookOMatic: opts.isCookOMatic,
    },
  };
}

function promptSmelting(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  oreFilter?: string
): void {
  const smithLvl = getSkillLevel(player, 'smithing');
  const recipes = oreFilter
    ? ALL_SMELTING_RECIPES.filter((r) => r.inputs.some((i) => i.itemId === oreFilter))
    : ALL_SMELTING_RECIPES;
  const list = recipes.length > 0 ? recipes : ALL_SMELTING_RECIPES;

  const options: MakeXOption[] = list.map((r) => {
    const maxQty = maxSmeltQty(world, player, r);
    return {
      recipeId: r.id,
      itemId: r.barItemId,
      name: getItem(r.barItemId)?.name ?? r.barItemId,
      levelReq: r.reqLevel,
      canMake: smithLvl >= r.reqLevel && maxQty > 0,
      maxQty,
    };
  });

  openMakeX(
    world,
    player,
    { kind: 'smelt', objectId: obj.id },
    'What would you like to smelt?',
    options
  );
}

// ============================================================================
// C2S SKILLING MESSAGES (makex_confirm, smith_anvil, tan_hide)
// ============================================================================

export function handleSkillingMessage(
  world: WorldHost,
  player: ServerPlayer,
  msg: C2SMessage
): boolean {
  if (msg.t === 'makex_confirm') {
    const ctx = player.pendingMakeX;
    player.pendingMakeX = null;
    world.sendJson(player, { t: 'modal_close' });
    if (player.activeTradeId) {
      world.addChat(player, 'You cannot do that while in a trade.', 'game');
      return true;
    }
    if (!ctx || isBlockedOrStunned(world, player)) return true;
    if (!isValidPositiveInt32(msg.qty)) return true;

    const reqQty = Math.min(28, msg.qty);

    if (ctx.kind === 'cook') {
      const recipe = COOKING_BY_ID.get(msg.recipeId);
      if (!recipe) return true;
      const obj = ctx.objectId ? world.map.objectsById.get(ctx.objectId) : undefined;
      const fire = ctx.fireId ? world.fires.get(ctx.fireId) : undefined;
      if (ctx.isRange) {
        if (!obj || obj.category !== 'range' || !isNearObject(player, obj, DEFAULT_INTERACT_REACH)) {
          world.addChat(player, 'You must be next to a cooking range to cook that.', 'game');
          return true;
        }
      } else {
        const isStaticCampfire =
          obj && obj.category === 'campfire' && isNearObject(player, obj, DEFAULT_INTERACT_REACH);
        const isLiveFire =
          fire &&
          fire.plane === player.plane &&
          Math.max(Math.abs(player.x - fire.x), Math.abs(player.z - fire.z)) <= DEFAULT_INTERACT_REACH;
        if (!isStaticCampfire && !isLiveFire) {
          world.addChat(player, 'You must be next to a lit fire to cook that.', 'game');
          return true;
        }
      }
      startCookingTask(world, player, recipe, reqQty, {
        objectId: ctx.objectId,
        fireId: ctx.fireId,
        isRange: Boolean(ctx.isRange),
        isCookOMatic: Boolean(ctx.isCookOMatic),
        targetX: obj?.x ?? fire?.x,
        targetZ: obj?.z ?? fire?.z,
        targetPlane: obj?.plane ?? fire?.plane ?? player.plane,
      });
      return true;
    }

    if (ctx.kind === 'smelt') {
      const recipe = SMELTING_BY_ID.get(msg.recipeId);
      if (!recipe) return true;
      const obj = ctx.objectId ? world.map.objectsById.get(ctx.objectId) : undefined;
      if (!obj || obj.category !== 'furnace' || !isNearObject(player, obj, DEFAULT_INTERACT_REACH)) {
        world.addChat(player, 'You must be next to a furnace to smelt.', 'game');
        return true;
      }
      const smithLvl = getSkillLevel(player, 'smithing');
      if (smithLvl < recipe.reqLevel) {
        world.addChat(
          player,
          `You need a Smithing level of ${recipe.reqLevel} to smelt that.`,
          'game'
        );
        return true;
      }
      const maxQty = maxSmeltQty(world, player, recipe);
      if (maxQty <= 0) {
        world.addChat(player, "You don't have the required ores to smelt that bar.", 'game');
        return true;
      }
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'smith', 4);
      world.sendSfx(player, 'furnace_smelt', player.x, player.z);
      player.activeSkilling = {
        kind: 'smelting',
        nextTick: world.tick + 4,
        objectId: obj.id,
        recipeId: recipe.id,
        remainingQty: Math.min(reqQty, maxQty),
        targetX: obj.x,
        targetZ: obj.z,
        targetPlane: obj.plane,
      };
      return true;
    }

    if (
      ctx.kind === 'spin' ||
      ctx.kind === 'leather' ||
      ctx.kind === 'gem' ||
      ctx.kind === 'fletch'
    ) {
      const rawRecipe = CRAFTING_BY_ID.get(msg.recipeId);
      const recipe = rawRecipe && rawRecipe.kind === ctx.kind ? rawRecipe : undefined;
      if (!recipe) return true;
      const obj = ctx.objectId ? world.map.objectsById.get(ctx.objectId) : undefined;
      if (ctx.kind === 'spin') {
        if (
          !obj ||
          obj.category !== 'spinning_wheel' ||
          !isNearObject(player, obj, DEFAULT_INTERACT_REACH)
        ) {
          world.addChat(player, 'You must be next to a spinning wheel to spin wool.', 'game');
          return true;
        }
      }
      const lvl = getSkillLevel(player, recipe.skill);
      if (lvl < recipe.reqLevel) {
        world.addChat(
          player,
          `You need level ${recipe.reqLevel} ${recipe.skill === 'fletching' ? 'Fletching' : 'Crafting'} to make that.`,
          'game'
        );
        return true;
      }
      const owned = world.countItem(player, recipe.inputItemId, { includeNoted: false });
      if (owned <= 0) {
        world.addChat(player, "You don't have the required materials.", 'game');
        return true;
      }
      if (ctx.kind === 'leather' && world.countItem(player, 'thread', { includeNoted: false }) <= 0) {
        world.addChat(player, 'You need thread to craft leather.', 'game');
        return true;
      }
      const cycleTicks = ctx.kind === 'gem' ? 2 : 3;
      const taskKind = ctx.kind === 'spin' ? 'spinning' : ctx.kind;
      if (obj) world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, ctx.kind === 'spin' ? 'spin_wheel' : 'fletch_craft', cycleTicks);
      player.activeSkilling = {
        kind: taskKind,
        nextTick: world.tick + cycleTicks,
        objectId: ctx.objectId,
        recipeId: recipe.id,
        remainingQty: Math.min(reqQty, owned),
        targetX: obj?.x,
        targetZ: obj?.z,
        targetPlane: obj?.plane ?? player.plane,
      };
      return true;
    }

    return true;
  }

  if (msg.t === 'smith_anvil') {
    if (player.activeTradeId) {
      world.addChat(player, 'You cannot smith while in a trade.', 'game');
      return true;
    }
    if (isBlockedOrStunned(world, player)) return true;
    if (!isValidPositiveInt32(msg.qty)) return true;
    const recipe = SMITHING_BY_ID.get(msg.recipeId);
    if (!recipe) return true;

    const anvil = findNearestObjectByCategory(world, player, 'anvil', DEFAULT_INTERACT_REACH);
    if (!anvil) {
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(player, 'You must be next to an anvil to smith.', 'game');
      return true;
    }
    if (isDoricAnvilBlocked(world, player, anvil)) {
      world.sendJson(player, { t: 'modal_close' });
      return true;
    }

    if (!hasTool(world, player, 'hammer')) {
      world.addChat(player, 'You need a hammer to smith at an anvil.', 'game');
      return true;
    }
    const smithLvl = getSkillLevel(player, 'smithing');
    const reqSmithLvl = getAuthenticSmithingReqLevel(recipe);
    if (smithLvl < reqSmithLvl) {
      world.addChat(
        player,
        `You need a Smithing level of ${reqSmithLvl} to forge a ${getItem(recipe.outputItemId)?.name ?? recipe.outputItemId}.`,
        'game'
      );
      return true;
    }
    const barCount = world.countItem(player, recipe.barItemId, { includeNoted: false });
    const maxMake = Math.floor(barCount / recipe.barsRequired);
    if (maxMake <= 0) {
      world.addChat(
        player,
        `You need at least ${recipe.barsRequired} ${getItem(recipe.barItemId)?.name.toLowerCase() ?? 'bars'} to smith that.`,
        'game'
      );
      return true;
    }

    const count = Math.min(msg.qty, maxMake);
    world.sendJson(player, { t: 'modal_close' });
    world.faceTile(player, anvil.x, anvil.z);
    world.playPlayerAnim(player, 'smith', 5);
    world.sendSfx(player, 'anvil_hit', player.x, player.z);
    player.activeSkilling = {
      kind: 'smithing',
      nextTick: world.tick + 5,
      objectId: anvil.id,
      recipeId: recipe.id,
      remainingQty: count,
      targetX: anvil.x,
      targetZ: anvil.z,
      targetPlane: anvil.plane,
    };
    return true;
  }

  if (msg.t === 'tan_hide') {
    if (player.activeTradeId) {
      world.addChat(player, 'You cannot tan hides while in a trade.', 'game');
      return true;
    }
    if (isBlockedOrStunned(world, player)) return true;
    if (!isValidPositiveInt32(msg.qty)) return true;
    const rawTan = CRAFTING_BY_ID.get(msg.recipeId);
    const recipe = rawTan && rawTan.kind === 'tan' ? rawTan : undefined;
    if (!recipe) return true;

    if (!isNearTanner(world, player, DEFAULT_INTERACT_REACH)) {
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(player, 'You must be near a tanner to tan hides.', 'game');
      return true;
    }

    const costPer = recipe.coinCost ?? 1;
    const hides = world.countItem(player, 'cowhide', { includeNoted: false });
    if (hides <= 0) {
      world.addChat(player, "You don't have any cowhides to tan.", 'game');
      return true;
    }
    const coins = world.countItem(player, 'coins', { includeNoted: false });
    const maxAffordable = Math.min(hides, Math.floor(coins / costPer));
    const toTan = Math.min(msg.qty, maxAffordable);

    if (toTan <= 0) {
      world.addChat(
        player,
        `You don't have enough coins! Ellis charges ${costPer} coin${costPer > 1 ? 's' : ''} per hide.`,
        'game'
      );
      return true;
    }

    const totalCoinCost = toTan * costPer;
    const removedCoins = world.removeItem(player, 'coins', totalCoinCost, { noted: false });
    if (removedCoins < totalCoinCost) {
      if (removedCoins > 0) world.giveItem(player, 'coins', removedCoins, { dropIfFull: false });
      return true;
    }
    const removedHides = world.removeItem(player, 'cowhide', toTan, { noted: false });
    if (removedHides < toTan) {
      const refund = (toTan - removedHides) * costPer;
      if (refund > 0) world.giveItem(player, 'coins', refund, { dropIfFull: false });
      if (removedHides <= 0) return true;
    }
    const actualTanned = removedHides;
    world.giveItem(player, recipe.outputItemId, actualTanned, { dropIfFull: true });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'coins_jingle', player.x, player.z);
    const outName = getItem(recipe.outputItemId)?.name.toLowerCase() ?? 'leather';
    world.addChat(
      player,
      `Ellis tans ${actualTanned} cowhide${actualTanned > 1 ? 's' : ''} into ${outName} for ${actualTanned * costPer} coins.`,
      'game'
    );

    const remainingHides = world.countItem(player, 'cowhide', { includeNoted: false });
    if (remainingHides > 0) {
      openTanningInterface(world, player);
    } else {
      world.sendJson(player, { t: 'modal_close' });
    }
    player.dirty = true;
    return true;
  }

  if (msg.t === 'craft_jewellery') {
    if (player.activeTradeId) {
      world.addChat(player, 'You cannot craft jewellery while in a trade.', 'game');
      return true;
    }
    if (isBlockedOrStunned(world, player)) return true;
    if (!isValidPositiveInt32(msg.qty)) return true;
    const recipe = JEWELLERY_RECIPES[msg.recipeId];
    if (!recipe || !getItem(recipe.outputId)) return true;

    const furnace = findNearestObjectByCategory(world, player, 'furnace', DEFAULT_INTERACT_REACH);
    if (!furnace) {
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(player, 'You must be next to a furnace to mould jewellery.', 'game');
      return true;
    }
    const craftLvl = getSkillLevel(player, 'crafting');
    if (craftLvl < recipe.reqLevel) {
      world.addChat(
        player,
        `You need a Crafting level of ${recipe.reqLevel} to mould that.`,
        'game'
      );
      return true;
    }
    if (
      recipe.mouldId &&
      getItem(recipe.mouldId) &&
      !hasTool(world, player, recipe.mouldId)
    ) {
      world.addChat(
        player,
        `You need a ${getItem(recipe.mouldId)?.name.toLowerCase() ?? 'mould'} to craft that.`,
        'game'
      );
      return true;
    }
    const barCount = world.countItem(player, recipe.barId, { includeNoted: false });
    const gemCount = recipe.gemId
      ? world.countItem(player, recipe.gemId, { includeNoted: false })
      : barCount;
    const count = Math.min(msg.qty, barCount, gemCount, 28);
    if (count <= 0) {
      world.addChat(player, "You don't have the required bars or gems.", 'game');
      return true;
    }

    world.faceTile(player, furnace.x, furnace.z);
    world.playPlayerAnim(player, 'smith', 3);
    world.sendSfx(player, 'furnace_smelt', furnace.x, furnace.z);
    world.removeItem(player, recipe.barId, count, { noted: false });
    if (recipe.gemId) {
      world.removeItem(player, recipe.gemId, count, { noted: false });
    }
    world.giveItem(player, recipe.outputId, count, { dropIfFull: true });
    world.grantXp(player, 'crafting', recipe.xp * count);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.sendJson(player, { t: 'modal_close' });
    world.addChat(
      player,
      `You mould ${count} x ${getItem(recipe.outputId)?.name ?? recipe.outputId} in the furnace.`,
      'game'
    );
    player.dirty = true;
    return true;
  }

  if (msg.t === 'canoe_travel') {
    if (player.activeTradeId || isBlockedOrStunned(world, player)) return true;
    if (player.tutorialStep < 25) {
      world.addChat(player, 'Complete or skip Tutorial Island before using River Lum canoes.', 'game');
      return true;
    }
    if (isPlayerTeleblocked(world, player)) {
      world.addChat(player, 'A teleport block prevents you from launching a canoe right now!', 'alert');
      return true;
    }
    const tierInfo = CANOE_TIERS[msg.tier];
    if (!tierInfo) return true;
    const axe = findBestAxe(player);
    if (!axe || axe === 'too_low_level') {
      world.addChat(player, 'You need an axe you can use to shape a canoe.', 'game');
      return true;
    }
    const wcLvl = getSkillLevel(player, 'woodcutting');
    if (wcLvl < tierInfo.reqLevel) {
      world.addChat(
        player,
        `You need a Woodcutting level of ${tierInfo.reqLevel} to make a ${tierInfo.label}.`,
        'game'
      );
      return true;
    }
    const fromIdx = CANOE_STOPS.findIndex((s) => s.id === msg.stationId);
    const dest = CANOE_STOPS.find((s) => s.id === msg.destId);
    const destIdx = CANOE_STOPS.findIndex((s) => s.id === msg.destId);
    if (fromIdx < 0 || !dest || destIdx < 0 || fromIdx === destIdx) return true;
    const fromStop = CANOE_STOPS[fromIdx];
    if (fromStop.wildernessOnly) {
      world.addChat(player, 'You cannot launch a return canoe from the Wilderness Pond.', 'game');
      return true;
    }
    // Security: strictly verify player is physically near the origin Canoe Station (closes remote teleport + XP spam exploit!)
    const nearAnchor =
      player.plane === fromStop.plane &&
      Math.max(Math.abs(player.x - fromStop.x), Math.abs(player.z - fromStop.z)) <= 12;
    const nearStationObj = world.map.objects.some(
      (o) =>
        o.plane === player.plane &&
        o.modelId === 'canoe_station' &&
        Math.max(Math.abs(player.x - o.x), Math.abs(player.z - o.z)) <= 8
    );
    if (!nearAnchor && !nearStationObj) {
      world.sendJson(player, { t: 'modal_close' });
      world.addChat(player, 'You must be standing next to a River Lum canoe station to launch a canoe.', 'game');
      return true;
    }
    if (dest.wildernessOnly && !tierInfo.canWildy) {
      world.addChat(
        player,
        'Only a Waka canoe (Woodcutting 57) can sail into the Wilderness Pond!',
        'game'
      );
      return true;
    }
    if (!dest.wildernessOnly && Math.abs(destIdx - fromIdx) > tierInfo.maxStops) {
      world.addChat(
        player,
        `A ${tierInfo.label} cannot paddle that far along the River Lum!`,
        'game'
      );
      return true;
    }

    // Find nearest walkable shore tile near destination stop
    let landX = dest.x;
    let landZ = dest.z;
    if (!isWalkableTile(world.map, dest.plane, landX, landZ)) {
      outer: for (let r = 1; r <= 6; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (isWalkableTile(world.map, dest.plane, dest.x + dx, dest.z + dz)) {
              landX = dest.x + dx;
              landZ = dest.z + dz;
              break outer;
            }
          }
        }
      }
    }

    world.grantXp(player, 'woodcutting', tierInfo.xp);
    world.playPlayerAnim(player, 'woodcut', 2);
    world.sendSfx(player, 'teleport');
    world.teleportPlayer(player, dest.plane, landX, landZ);
    world.sendJson(player, { t: 'modal_close' });
    world.addChat(
      player,
      `You shape a ${tierInfo.label} and paddle up the River Lum to ${dest.name}!`,
      dest.wildernessOnly ? 'alert' : 'game'
    );
    world.savePlayerDirty(player);
    return true;
  }

  return false;
}

// ============================================================================
// OBJECT INTERACTIONS
// ============================================================================

export function handleSkillingObjectInteract(
  world: WorldHost,
  player: ServerPlayer,
  obj: WorldObjectDef,
  action: string
): boolean {
  if (isBlockedOrStunned(world, player)) return false;
  const act = action.toLowerCase();

  // 1. WOODCUTTING
  if (obj.category === 'tree' && (act === 'chop down' || act === 'chop')) {
    if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
      world.addChat(player, 'This tree has already been chopped down.', 'game');
      return true;
    }
    const tree = ALL_WOODCUTTING_TREES[obj.resourceType ?? 'regular'];
    if (!tree) return false;
    const wcLvl = getSkillLevel(player, 'woodcutting');
    if (wcLvl < tree.reqLevel) {
      world.addChat(
        player,
        `You need a Woodcutting level of ${tree.reqLevel} to chop down this tree.`,
        'game'
      );
      return true;
    }
    const axe = findBestAxe(player);
    if (!axe) {
      world.addChat(player, 'You need an axe to chop down this tree.', 'game');
      return true;
    }
    if (axe === 'too_low_level') {
      world.addChat(
        player,
        'You do not have an axe which you have the Woodcutting level to use.',
        'game'
      );
      return true;
    }
    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to hold any more logs.', 'game');
      return true;
    }

    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'woodcut', 4);
    world.sendSfx(player, 'woodcut_chop', obj.x, obj.z);
    world.addChat(player, 'You swing your axe at the tree.', 'game');
    player.activeSkilling = {
      kind: 'woodcutting',
      nextTick: world.tick + 4,
      objectId: obj.id,
      recipeId: tree.id,
      targetX: obj.x,
      targetZ: obj.z,
      targetPlane: obj.plane,
      meta: { axeMult: axe.mult, attempts: 0 },
    };
    return true;
  }

  // 2. MINING (Prospect & Mine)
  if (obj.category === 'rock') {
    const rock = getMiningRockDef(obj.resourceType);
    if (!rock) return false;

    if (act === 'prospect') {
      world.faceTile(player, obj.x, obj.z);
      if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
        world.addChat(player, 'There is currently no ore available in this rock.', 'game');
        return true;
      }
      world.playPlayerAnim(player, 'open_interact', 2);
      world.addChat(player, 'You examine the rock for ores...', 'game');
      player.activeSkilling = {
        kind: 'mining',
        nextTick: world.tick + 2,
        objectId: obj.id,
        recipeId: rock.id,
        targetX: obj.x,
        targetZ: obj.z,
        targetPlane: obj.plane,
        meta: { mode: 'prospect' },
      };
      return true;
    }

    if (act === 'mine') {
      if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
        world.addChat(player, 'There is currently no ore available in this rock.', 'game');
        return true;
      }
      const mineLvl = getSkillLevel(player, 'mining');
      if (mineLvl < rock.reqLevel) {
        world.addChat(
          player,
          `You need a Mining level of ${rock.reqLevel} to mine this rock.`,
          'game'
        );
        return true;
      }
      const pick = findBestPickaxe(player);
      if (!pick) {
        world.addChat(player, 'You need a pickaxe to mine this rock.', 'game');
        return true;
      }
      if (pick === 'too_low_level') {
        world.addChat(
          player,
          'You do not have a pickaxe which you have the Mining level to use.',
          'game'
        );
        return true;
      }
      if (world.freeInventorySlots(player) <= 0) {
        world.addChat(player, 'Your inventory is too full to hold any more ore.', 'game');
        return true;
      }

      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'mine', pick.cycleTicks);
      world.sendSfx(player, 'mine_hit', obj.x, obj.z);
      world.addChat(player, 'You swing your pick at the rock.', 'game');
      player.activeSkilling = {
        kind: 'mining',
        nextTick: world.tick + pick.cycleTicks,
        objectId: obj.id,
        recipeId: rock.id,
        targetX: obj.x,
        targetZ: obj.z,
        targetPlane: obj.plane,
        meta: { mode: 'mine', cycleTicks: pick.cycleTicks },
      };
      return true;
    }
  }

  // 3. FISHING
  if (obj.category === 'fishing_spot') {
    const methodKey = ALL_FISHING_METHODS[act] ? act : (obj.resourceType ?? 'net');
    const method = ALL_FISHING_METHODS[methodKey];
    if (!method) return false;

    const minReq = Math.min(...method.catches.map((c) => c.reqLevel));
    const fishLvl = getSkillLevel(player, 'fishing');
    if (fishLvl < minReq) {
      world.addChat(
        player,
        `You need a Fishing level of ${minReq} to fish here.`,
        'game'
      );
      return true;
    }
    if (!hasTool(world, player, method.toolItemId)) {
      const toolName = getItem(method.toolItemId)?.name.toLowerCase() ?? 'fishing gear';
      world.addChat(player, `You need a ${toolName} to fish here.`, 'game');
      return true;
    }
    if (
      method.baitItemId &&
      world.countItem(player, method.baitItemId, { includeNoted: false }) <= 0
    ) {
      const baitName = getItem(method.baitItemId)?.name.toLowerCase() ?? 'bait';
      world.addChat(player, `You need ${baitName} to fish here.`, 'game');
      return true;
    }
    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to hold any more fish.', 'game');
      return true;
    }

    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, method.animId, 5);
    world.sendSfx(player, 'fishing_cast', obj.x, obj.z);
    world.addChat(
      player,
      `You cast out your ${getItem(method.toolItemId)?.name.toLowerCase() ?? 'fishing tool'}...`,
      'game'
    );
    player.activeSkilling = {
      kind: 'fishing',
      nextTick: world.tick + 5,
      objectId: obj.id,
      recipeId: method.id,
      targetX: obj.x,
      targetZ: obj.z,
      targetPlane: obj.plane,
      meta: { attempts: 0 },
    };
    return true;
  }

  // 4. COOKING RANGE (Left-click Cook scans inventory!)
  if ((obj.category === 'range' || obj.category === 'campfire') && act === 'cook') {
    const isRange = obj.category === 'range';
    const fire = isRange ? undefined : world.getFireAt(obj.plane, obj.x, obj.z) ?? world.fires.get(obj.id);
    const isCookOMatic =
      obj.questTag === 'lumbridge_range' && (player.quests.cooks_assistant ?? 0) >= 2;
    const cookLvl = getSkillLevel(player, 'cooking');

    const available: { recipe: CookingRecipe; count: number }[] = [];
    for (const recipe of ALL_COOKING_RECIPES) {
      if (recipe.rangeOnly && !isRange) continue;
      const count = world.countItem(player, recipe.rawItemId, { includeNoted: false });
      if (count > 0) available.push({ recipe, count });
    }

    if (available.length === 0) {
      world.addChat(player, "You don't have anything to cook.", 'game');
      return true;
    }

    if (available.length === 1 && available[0].count === 1) {
      startCookingTask(world, player, available[0].recipe, 1, {
        objectId: isRange || !fire ? obj.id : undefined,
        fireId: fire?.id,
        isRange,
        isCookOMatic,
        targetX: obj.x,
        targetZ: obj.z,
        targetPlane: obj.plane,
      });
      return true;
    }

    const options: MakeXOption[] = available.map(({ recipe, count }) => ({
      recipeId: recipe.id,
      itemId: recipe.cookedItemId,
      name: getItem(recipe.cookedItemId)?.name ?? recipe.cookedItemId,
      levelReq: recipe.reqLevel,
      canMake: cookLvl >= recipe.reqLevel && count > 0,
      maxQty: count,
    }));

    openMakeX(
      world,
      player,
      {
        kind: 'cook',
        objectId: isRange || !fire ? obj.id : undefined,
        fireId: fire?.id,
        isRange,
        isCookOMatic,
      },
      'What would you like to cook?',
      options
    );
    return true;
  }

  // 5. FURNACE SMELTING
  if (obj.category === 'furnace' && act === 'smelt') {
    world.faceTile(player, obj.x, obj.z);
    promptSmelting(world, player, obj);
    return true;
  }

  // 6. ANVIL SMITHING (Gates Doric's Anvils until Doric's Quest is complete!)
  if (obj.category === 'anvil' && act === 'smith') {
    if (isDoricAnvilBlocked(world, player, obj)) {
      return true;
    }
    world.faceTile(player, obj.x, obj.z);
    openAnvilInterface(world, player);
    return true;
  }

  // 7. SPINNING WHEEL (Wool -> Ball of Wool, Flax -> Bow String!)
  if (obj.category === 'spinning_wheel' && act === 'spin') {
    world.faceTile(player, obj.x, obj.z);
    const woolCount = world.countItem(player, 'wool', { includeNoted: false });
    const flaxCount = world.countItem(player, 'flax', { includeNoted: false });
    if (woolCount <= 0 && flaxCount <= 0) {
      world.addChat(player, 'You need some wool or flax to spin on the spinning wheel.', 'game');
      return true;
    }
    const opts: MakeXOption[] = [];
    const woolRecipe = CRAFTING_BY_ID.get('spin_wool');
    if (woolRecipe && woolCount > 0) {
      opts.push({
        recipeId: woolRecipe.id,
        itemId: woolRecipe.outputItemId,
        name: getItem(woolRecipe.outputItemId)?.name ?? 'Ball of wool',
        levelReq: woolRecipe.reqLevel,
        canMake: true,
        maxQty: woolCount,
      });
    }
    const flaxRecipe = CRAFTING_BY_ID.get('spin_bow_string') ?? CRAFTING_BY_ID.get('spin_flax');
    if (flaxRecipe && flaxCount > 0) {
      opts.push({
        recipeId: flaxRecipe.id,
        itemId: flaxRecipe.outputItemId,
        name: getItem(flaxRecipe.outputItemId)?.name ?? 'Bow string',
        levelReq: flaxRecipe.reqLevel,
        canMake: getSkillLevel(player, 'crafting') >= flaxRecipe.reqLevel,
        maxQty: flaxCount,
      });
    }
    if (opts.length === 0) {
      world.addChat(player, 'You have nothing suitable to spin here.', 'game');
      return true;
    }
    openMakeX(
      world,
      player,
      { kind: 'spin', objectId: obj.id },
      'What would you like to spin?',
      opts
    );
    return true;
  }

  // 8. RUNECRAFTING ALTAR (All 6 F2P Altars: Air, Mind, Water, Earth, Fire, Body!)
  if (obj.category === 'runecraft_altar' && (act === 'craft-rune' || act === 'craft')) {
    const altarId = obj.resourceType ?? 'air';
    const altar = getRunecraftAltarDef(altarId);
    const rcLvl = getSkillLevel(player, 'runecrafting');
    if (rcLvl < altar.reqLevel) {
      world.addChat(
        player,
        `You need a Runecrafting level of ${altar.reqLevel} to craft runes at the ${altar.name}.`,
        'game'
      );
      return true;
    }
    const essCount = world.countItem(player, 'rune_essence', { includeNoted: false });
    if (essCount <= 0) {
      world.addChat(player, 'You need Rune Essence to craft runes here.', 'game');
      return true;
    }
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'pray', 2);
    world.sendSfx(player, 'runecraft_bind', obj.x, obj.z);
    player.activeSkilling = {
      kind: 'runecrafting',
      nextTick: world.tick + 2,
      objectId: obj.id,
      recipeId: altar.id,
      targetX: obj.x,
      targetZ: obj.z,
      targetPlane: obj.plane,
    };
    return true;
  }

  // 9. MARKET STALL THIEVING
  if (obj.category === 'market_stall' && act === 'steal-from') {
    if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
      world.addChat(player, 'This stall has already been looted.', 'game');
      return true;
    }
    const stallKey = obj.resourceType ?? 'bakery';
    const stall = MARKET_STALLS[stallKey];
    if (!stall) return false;

    const thiefLvl = getSkillLevel(player, 'thieving');
    if (thiefLvl < stall.reqLevel) {
      world.addChat(
        player,
        `You need a Thieving level of ${stall.reqLevel} to steal from this stall.`,
        'game'
      );
      return true;
    }
    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to carry anything else.', 'game');
      return true;
    }

    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'pickpocket', 3);
    player.activeSkilling = {
      kind: 'thieving',
      nextTick: world.tick + 3,
      objectId: obj.id,
      recipeId: stallKey,
      targetX: obj.x,
      targetZ: obj.z,
      targetPlane: obj.plane,
      meta: { mode: 'stall' },
    };
    return true;
  }

  // 10. AGILITY OBSTACLES
  if (obj.category === 'agility' && obj.agilityObstacleId) {
    const ag = AGILITY_BY_ID[obj.agilityObstacleId];
    if (!ag) return false;
    const agiLvl = getSkillLevel(player, 'agility');
    if (agiLvl < ag.reqLevel) {
      world.addChat(
        player,
        `You need an Agility level of ${ag.reqLevel} to traverse this obstacle.`,
        'game'
      );
      return true;
    }
    world.faceTile(player, ag.endX, ag.endZ);
    world.playPlayerAnim(player, 'emote_jump', ag.ticks);
    world.sendSfx(player, 'agility_step', obj.x, obj.z);
    world.addChat(
      player,
      `You ${ag.action.toLowerCase().replace('-', ' ')} the ${ag.name.toLowerCase()}...`,
      'game'
    );
    player.activeSkilling = {
      kind: 'agility',
      nextTick: world.tick + ag.ticks,
      objectId: obj.id,
      recipeId: ag.id,
    };
    return true;
  }

  // 11. CHURCH ALTARS & MAGE BANK GOD STATUES (PRAYER RECHARGE + GOD CAPES!)
  const isMageBankGodStatue =
    act === 'pray-at' &&
    (obj.questTag?.startsWith('mage_bank_statue_') || obj.name.startsWith('Statue of '));
  if ((obj.category === 'altar' && act === 'pray-at') || isMageBankGodStatue) {
    const basePrayer = player.skills.prayer.level;
    const altarBuilding = getBuildingById(world.map, obj.buildingId);
    const isEdgevilleMonastery =
      !isMageBankGodStatue &&
      (Boolean(altarBuilding?.name.toLowerCase().includes('monastery')) ||
        obj.name.toLowerCase().includes('monastery'));
    const targetPrayer = basePrayer + (isEdgevilleMonastery ? 2 : 0);

    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'pray', 2);
    world.sendSfx(player, 'pray_altar', obj.x, obj.z);

    if (player.currentPrayer < targetPrayer) {
      player.currentPrayer = targetPrayer;
      player.skills.prayer.boostedLevel = targetPrayer;
      world.sendPrayers(player);
      world.sendSkills(player);
      world.addChat(
        player,
        isEdgevilleMonastery
          ? 'You recharge your Prayer points at the sacred Edgeville Monastery Altar (+2 bonus!).'
          : 'You recharge your Prayer points.',
        'game'
      );
      player.dirty = true;
    } else if (!isMageBankGodStatue) {
      world.addChat(player, 'You already have full Prayer points.', 'game');
    }

    if (isMageBankGodStatue) {
      const lowerName = obj.name.toLowerCase();
      const god = lowerName.includes('saradomin')
        ? { id: 'god_cape_saradomin', label: 'Saradomin' }
        : lowerName.includes('guthix')
          ? { id: 'god_cape_guthix', label: 'Guthix' }
          : { id: 'god_cape_zamorak', label: 'Zamorak' };
      const ownsCape =
        world.countItem(player, god.id, { includeNoted: true }) > 0 ||
        player.equipment.cape?.itemId === god.id ||
        player.bank.items.some((b) => b && b.itemId === god.id);
      if (!ownsCape) {
        const added = world.giveItem(player, god.id, 1, { dropIfFull: true });
        if (added > 0) world.sendInventory(player);
        world.addChat(
          player,
          `You kneel before the ${obj.name}. ${god.label} blesses you with a shimmering ${god.label} cape!`,
          'milestone'
        );
      } else {
        world.addChat(
          player,
          `You feel the serene power of ${god.label} wash over you.`,
          'game'
        );
      }
      world.savePlayerDirty(player);
    }
    return true;
  }

  // 11b. RIVER LUM CANOE STATIONS
  if (
    obj.category === 'canoe_station' ||
    obj.name.toLowerCase().includes('canoe station')
  ) {
    const axe = findBestAxe(player);
    if (!axe || axe === 'too_low_level') {
      world.addChat(player, 'You need an axe to shape a canoe at this station.', 'game');
      return true;
    }
    const stationId =
      obj.resourceType ??
      (obj.z > 760
        ? 'lumbridge'
        : obj.z > 650
          ? 'champions_guild'
          : obj.z > 560
            ? 'barbarian_village'
            : 'edgeville');
    world.sendJson(player, {
      t: 'canoe_open',
      stationId,
      woodcuttingLevel: getSkillLevel(player, 'woodcutting'),
    });
    return true;
  }

  // 11c. PICKABLE CROPS (Cabbage, Onion, Potato, Redberries, Cadava Berries, Bananas)
  if (act === 'pick' && obj.category !== 'wheat') {
    const lowerName = obj.name.toLowerCase();
    const cropItemId =
      obj.resourceType && getItem(obj.resourceType)
        ? obj.resourceType
        : lowerName.includes('cabbage')
          ? 'cabbage'
          : lowerName.includes('onion')
            ? 'onion'
            : lowerName.includes('potato')
              ? 'potato'
              : lowerName.includes('redberr')
                ? 'redberries'
                : lowerName.includes('cadava')
                  ? 'cadava_berries'
                  : lowerName.includes('banana')
                    ? 'banana'
                    : null;
    if (cropItemId && getItem(cropItemId)) {
      if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
        world.addChat(player, 'There is nothing left to pick here right now.', 'game');
        return true;
      }
      if (world.freeInventorySlots(player) <= 0) {
        world.addChat(player, 'Your inventory is too full to pick that.', 'game');
        return true;
      }
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'pickpocket', 2);
      world.giveItem(player, cropItemId, 1);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.setObjectState(obj.id, ObjectDeltaState.DEPLETED, 25);
      world.addChat(
        player,
        `You pick some ${getItem(cropItemId)?.name.toLowerCase() ?? cropItemId}.`,
        'game'
      );
      return true;
    }
  }

  // 12. WORLD GATHERING HELPERS (Wheat, Mill Lane Mill, Fountain)
  if (obj.category === 'wheat' && act === 'pick') {
    if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
      world.addChat(player, 'This wheat has already been picked.', 'game');
      return true;
    }
    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to pick any grain.', 'game');
      return true;
    }
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'pickpocket', 2);
    world.giveItem(player, 'wheat', 1);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.setObjectState(obj.id, ObjectDeltaState.DEPLETED, 20);
    world.addChat(player, 'You pick some golden grain.', 'game');
    return true;
  }

  if (obj.category === 'hopper' && act === 'fill') {
    world.faceTile(player, obj.x, obj.z);
    if (player.hopperHasWheat) {
      world.addChat(
        player,
        'There is already grain in the hopper. Operate the hopper controls to grind it!',
        'game'
      );
      return true;
    }
    if (world.countItem(player, 'wheat', { includeNoted: false }) <= 0) {
      world.addChat(player, 'You need some grain to put into the hopper.', 'game');
      return true;
    }
    world.removeItem(player, 'wheat', 1, { noted: false });
    world.recalcWeight(player);
    world.sendInventory(player);
    player.hopperHasWheat = true;
    world.addChat(
      player,
      'You pour the grain into the hopper. Pull the hopper controls to grind it into flour!',
      'game'
    );
    return true;
  }

  if (obj.category === 'hopper_controls' && act === 'operate') {
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'smith', 2);
    world.sendSfx(player, 'mill_grind', obj.x, obj.z);
    if (!player.hopperHasWheat) {
      world.addChat(player, 'You operate the controls, but the hopper is empty.', 'game');
      return true;
    }
    if (player.flourBinCount >= 30) {
      world.addChat(
        player,
        'The flour bin downstairs is already full (30/30)! Empty some flour with pots first.',
        'game'
      );
      return true;
    }
    player.hopperHasWheat = false;
    player.flourBinCount++;
    world.addChat(
      player,
      'You operate the hopper. The grain is milled and falls into the flour bin on the ground floor!',
      'game'
    );
    return true;
  }

  if (obj.category === 'flour_bin' && act === 'empty') {
    world.faceTile(player, obj.x, obj.z);
    if (player.flourBinCount <= 0) {
      world.addChat(
        player,
        'The flour bin is empty. Put grain into the hopper on the top floor and operate the controls.',
        'game'
      );
      return true;
    }
    if (world.countItem(player, 'pot', { includeNoted: false }) <= 0) {
      world.addChat(player, 'You need an empty pot to hold the flour.', 'game');
      return true;
    }
    world.removeItem(player, 'pot', 1, { noted: false });
    world.giveItem(player, 'pot_of_flour', 1);
    player.flourBinCount--;
    world.recalcWeight(player);
    world.sendInventory(player);
    world.addChat(player, 'You fill your pot with freshly milled flour.', 'game');
    return true;
  }

  if (isWaterSourceObject(obj) && (act === 'fill-bucket' || act === 'fill' || act === 'use')) {
    world.faceTile(player, obj.x, obj.z);
    for (const [emptyId, filledId] of Object.entries(WATER_CONTAINER_MAP)) {
      if (
        getItem(filledId) &&
        world.countItem(player, emptyId, { includeNoted: false }) > 0
      ) {
        world.playPlayerAnim(player, 'cook', 2);
        world.sendSfx(player, 'water_fill', obj.x, obj.z);
        world.removeItem(player, emptyId, 1, { noted: false });
        world.giveItem(player, filledId, 1);
        world.recalcWeight(player);
        world.sendInventory(player);
        world.addChat(
          player,
          `You fill the ${getItem(emptyId)?.name.toLowerCase() ?? emptyId} with water.`,
          'game'
        );
        return true;
      }
    }
    world.addChat(player, 'You need an empty bucket, jug, bowl, or vial to fill with water.', 'game');
    return true;
  }

  return false;
}

// ============================================================================
// NPC SKILLING INTERACTIONS (Shear Sheep, Milk Dairy Cow, Pickpocket, Tanner)
// ============================================================================

function tryShearSheep(world: WorldHost, player: ServerPlayer, npc: ServerNpc): boolean {
  if (!hasTool(world, player, 'shears')) {
    world.addChat(player, 'You need a pair of shears to shear a sheep.', 'game');
    return true;
  }
  if (npc.typeId === 'penguin_sheep') {
    world.faceTile(player, npc.x, npc.z);
    world.queueOverhead(
      {
        entityKind: 1,
        entityId: npc.id,
        color: 0,
        effect: 0,
        text: 'Baa! ...I mean, NOOT!',
      },
      npc.plane,
      npc.x,
      npc.z
    );
    world.addChat(
      player,
      "The sheep's wool unzips slightly — wait, that's two penguins in a sheep costume!",
      'game'
    );
    return true;
  }
  if (npc.sheared) {
    world.addChat(player, 'This sheep has already been sheared.', 'game');
    return true;
  }
  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is too full to hold any wool.', 'game');
    return true;
  }
  world.faceTile(player, npc.x, npc.z);
  world.playPlayerAnim(player, 'pickpocket', 2);
  // Authentic OSRS 25% sheep escape chance on mainland!
  if (!isOnTutorialIsland(player) && Math.random() < 0.25) {
    world.addChat(player, 'The sheep manages to get away from you!', 'game');
    return true;
  }
  npc.sheared = true;
  npc.regrowWoolAtTick = world.tick + 25;
  world.giveItem(player, 'wool', 1);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSfx(player, 'sheep_shear', npc.x, npc.z);
  world.addChat(player, 'You get some wool.', 'game');
  return true;
}

function tryMilkCow(world: WorldHost, player: ServerPlayer, npc: ServerNpc): boolean {
  if (world.countItem(player, 'bucket', { includeNoted: false }) <= 0) {
    world.addChat(player, "You'll need an empty bucket to milk the dairy cow.", 'game');
    return true;
  }
  world.faceTile(player, npc.x, npc.z);
  world.playPlayerAnim(player, 'cook', 2);
  world.removeItem(player, 'bucket', 1, { noted: false });
  world.giveItem(player, 'bucket_of_milk', 1);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSfx(player, 'milk_cow', npc.x, npc.z);
  world.addChat(player, 'You milk the cow and fill your bucket with fresh milk.', 'game');
  return true;
}

export function handleSkillingNpcInteract(
  world: WorldHost,
  player: ServerPlayer,
  npc: ServerNpc,
  action: string
): boolean {
  if (isBlockedOrStunned(world, player)) return false;
  const act = action.toLowerCase();

  if (npc.archetype.isShearableSheep && act === 'shear') {
    return tryShearSheep(world, player, npc);
  }

  if (npc.archetype.isDairyCow && act === 'milk') {
    return tryMilkCow(world, player, npc);
  }

  if (npc.archetype.isTanner && (act === 'trade' || act === 'tan')) {
    world.faceTile(player, npc.x, npc.z);
    openTanningInterface(world, player);
    return true;
  }

  if (act === 'pickpocket' && npc.archetype.pickpocket) {
    if (npc.dead) return true;
    const pp = npc.archetype.pickpocket;
    const thiefLvl = getSkillLevel(player, 'thieving');
    if (thiefLvl < pp.reqLevel) {
      world.addChat(
        player,
        `You need a Thieving level of ${pp.reqLevel} to pickpocket a ${npc.archetype.name}.`,
        'game'
      );
      return true;
    }
    if (
      world.freeInventorySlots(player) <= 0 &&
      world.countItem(player, 'coins', { includeNoted: false }) <= 0
    ) {
      world.addChat(player, 'Your inventory is full.', 'game');
      return true;
    }

    world.faceTile(player, npc.x, npc.z);
    world.playPlayerAnim(player, 'pickpocket', 2);
    world.addChat(
      player,
      `You attempt to pick the ${npc.archetype.name.toLowerCase()}'s pocket.`,
      'game'
    );
    player.activeSkilling = {
      kind: 'thieving',
      nextTick: world.tick + 2,
      meta: { mode: 'pickpocket', npcId: npc.id },
    };
    return true;
  }

  return false;
}

// ============================================================================
// ITEM-ON-OBJECT, ITEM-ON-ITEM, ITEM-ON-NPC INTERACTIONS
// ============================================================================

export function handleSkillingItemOnObject(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  obj: WorldObjectDef
): boolean {
  if (isBlockedOrStunned(world, player)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;
  const itemId = stack.itemId;

  // Cooking: Raw food or Bread Dough on Range or Fire
  const fire =
    obj.category === 'campfire' || obj.id >= 50000
      ? world.fires.get(obj.id) ?? world.getFireAt(obj.plane, obj.x, obj.z)
      : world.getFireAt(obj.plane, obj.x, obj.z);
  const isRange = obj.category === 'range';
  const isFire = !isRange && (obj.category === 'campfire' || obj.id >= 50000 || Boolean(fire));

  if (isRange || isFire) {
    // Authentic OSRS: Deliberately burn cooked meat on a fire/range for Witch's Potion!
    if (itemId === 'cooked_meat' && getItem('burnt_meat')) {
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'cook', 2);
      world.sendSfx(player, 'cook_sizzle', player.x, player.z);
      world.removeItem(player, 'cooked_meat', 1, { noted: false, slot });
      world.giveItem(player, 'burnt_meat', 1);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.addChat(player, 'You deliberately burn the perfectly good meat.', 'game');
      return true;
    }

    const recipe = ALL_COOKING_BY_RAW[itemId];
    if (!recipe) return false;
    if (recipe.rangeOnly && !isRange) {
      world.addChat(player, 'You can only bake that on a cooking range.', 'game');
      return true;
    }
    const cookLvl = getSkillLevel(player, 'cooking');
    if (cookLvl < recipe.reqLevel) {
      world.addChat(
        player,
        `You need a Cooking level of ${recipe.reqLevel} to cook that.`,
        'game'
      );
      return true;
    }
    const isCookOMatic =
      obj.questTag === 'lumbridge_range' && (player.quests.cooks_assistant ?? 0) >= 2;
    const count = world.countItem(player, recipe.rawItemId, { includeNoted: false });

    if (count <= 1) {
      startCookingTask(world, player, recipe, 1, {
        objectId: isRange || !fire ? obj.id : undefined,
        fireId: fire?.id,
        isRange,
        isCookOMatic,
        targetX: obj.x,
        targetZ: obj.z,
        targetPlane: obj.plane,
      });
    } else {
      openMakeX(
        world,
        player,
        {
          kind: 'cook',
          objectId: isRange || !fire ? obj.id : undefined,
          fireId: fire?.id,
          isRange,
          isCookOMatic,
          rawItemId: recipe.rawItemId,
        },
        'How many would you like to cook?',
        [
          {
            recipeId: recipe.id,
            itemId: recipe.cookedItemId,
            name: getItem(recipe.cookedItemId)?.name ?? recipe.cookedItemId,
            levelReq: recipe.reqLevel,
            canMake: cookLvl >= recipe.reqLevel,
            maxQty: count,
          },
        ]
      );
    }
    return true;
  }

  // Smelting & Jewellery Moulding on Furnace
  if (obj.category === 'furnace') {
    if (itemId === 'gold_bar' || itemId === 'silver_bar') {
      const gems: string[] = [];
      for (const g of ['sapphire', 'emerald', 'ruby', 'diamond']) {
        if (world.countItem(player, g, { includeNoted: false }) > 0) gems.push(g);
      }
      world.faceTile(player, obj.x, obj.z);
      world.sendJson(player, {
        t: 'jewellery_open',
        goldBars: world.countItem(player, 'gold_bar', { includeNoted: false }),
        silverBars: world.countItem(player, 'silver_bar', { includeNoted: false }),
        craftingLevel: getSkillLevel(player, 'crafting'),
        availableGems: gems,
      });
      return true;
    }
    const matchesOre = ALL_SMELTING_RECIPES.some((r) =>
      r.inputs.some((i) => i.itemId === itemId)
    );
    if (matchesOre) {
      world.faceTile(player, obj.x, obj.z);
      promptSmelting(world, player, obj, itemId);
      return true;
    }
  }

  // Anvil: Metal Bar on Anvil
  if (obj.category === 'anvil' && SMITHING_BY_BAR[itemId]) {
    if (isDoricAnvilBlocked(world, player, obj)) return true;
    world.faceTile(player, obj.x, obj.z);
    openAnvilInterface(world, player, itemId);
    return true;
  }

  // Spinning Wheel: Wool or Flax on Spinning Wheel
  if (obj.category === 'spinning_wheel' && (itemId === 'wool' || itemId === 'flax')) {
    return handleSkillingObjectInteract(world, player, obj, 'Spin');
  }

  // Mill Lane Mill: Grain on Hopper, Pot on Flour Bin
  if (obj.category === 'hopper' && itemId === 'wheat') {
    return handleSkillingObjectInteract(world, player, obj, 'Fill');
  }
  if (obj.category === 'flour_bin' && itemId === 'pot') {
    return handleSkillingObjectInteract(world, player, obj, 'Empty');
  }

  // Water Sources (Wells, Sinks, Fountains, Waterpumps): Fill Bucket/Jug/Bowl/Vial!
  if (isWaterSourceObject(obj) && WATER_CONTAINER_MAP[itemId]) {
    const filledId = WATER_CONTAINER_MAP[itemId];
    if (getItem(filledId)) {
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'cook', 2);
      world.sendSfx(player, 'water_fill', obj.x, obj.z);
      world.removeItem(player, itemId, 1, { noted: false, slot });
      world.giveItem(player, filledId, 1);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.addChat(
        player,
        `You fill the ${getItem(itemId)?.name.toLowerCase() ?? itemId} with water.`,
        'game'
      );
      return true;
    }
  }

  // Runecrafting Altar: Rune Essence -> Runes OR Talisman + Tiara -> Elemental Tiara!
  if (obj.category === 'runecraft_altar') {
    if (itemId === 'rune_essence') {
      return handleSkillingObjectInteract(world, player, obj, 'Craft-rune');
    }
    const altarId = obj.resourceType ?? 'air';
    const matchingTalisman = `${altarId}_talisman`;
    const tiaraOut = `${altarId}_tiara`;
    const tiaraBase = world.countItem(player, 'silver_tiara', { includeNoted: false }) > 0
      ? 'silver_tiara'
      : 'tiara';
    if (
      (itemId === matchingTalisman || itemId === 'tiara' || itemId === 'silver_tiara') &&
      getItem(tiaraOut) &&
      world.countItem(player, matchingTalisman, { includeNoted: false }) > 0 &&
      world.countItem(player, tiaraBase, { includeNoted: false }) > 0
    ) {
      const tiaraXpMap: Record<string, number> = {
        air: 25,
        mind: 27.5,
        water: 30,
        earth: 32.5,
        fire: 35,
        body: 37.5,
      };
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'pray', 2);
      world.sendSfx(player, 'runecraft_bind', obj.x, obj.z);
      world.removeItem(player, matchingTalisman, 1, { noted: false });
      world.removeItem(player, tiaraBase, 1, { noted: false });
      world.giveItem(player, tiaraOut, 1);
      world.grantXp(player, 'runecrafting', tiaraXpMap[altarId] ?? 25);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.addChat(
        player,
        `You bind the power of the talisman into your tiara, creating a ${getItem(tiaraOut)?.name ?? tiaraOut}!`,
        'game'
      );
      return true;
    }
  }

  // Pottery Wheel & Pottery Oven
  if (
    itemId === 'soft_clay' &&
    (obj.name.toLowerCase().includes("potter's wheel") || obj.name.toLowerCase().includes('pottery wheel'))
  ) {
    const outId = getItem('unfired_pot') ? 'unfired_pot' : 'pot';
    world.faceTile(player, obj.x, obj.z);
    world.playPlayerAnim(player, 'cook', 3);
    world.removeItem(player, 'soft_clay', 1, { noted: false, slot });
    world.giveItem(player, outId, 1);
    world.grantXp(player, 'crafting', 6.3);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.addChat(player, `You shape the soft clay into an ${getItem(outId)?.name.toLowerCase() ?? outId}.`, 'game');
    return true;
  }
  if (
    itemId.startsWith('unfired_') &&
    (obj.name.toLowerCase().includes('pottery oven') || obj.category === 'furnace')
  ) {
    const firedId = itemId.replace('unfired_', '');
    if (getItem(firedId)) {
      world.faceTile(player, obj.x, obj.z);
      world.playPlayerAnim(player, 'cook', 3);
      world.removeItem(player, itemId, 1, { noted: false, slot });
      world.giveItem(player, firedId, 1);
      world.grantXp(player, 'crafting', 6.3);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.addChat(player, `You fire the clay into a finished ${getItem(firedId)?.name.toLowerCase() ?? firedId}.`, 'game');
      return true;
    }
  }

  return false;
}

export function handleSkillingItemOnItem(
  world: WorldHost,
  player: ServerPlayer,
  fromSlot: number,
  toSlot: number
): boolean {
  if (player.activeTradeId) return false;
  if (
    !isValidSlot(fromSlot, INVENTORY_SIZE) ||
    !isValidSlot(toSlot, INVENTORY_SIZE) ||
    fromSlot === toSlot ||
    isBlockedOrStunned(world, player)
  ) {
    return false;
  }
  const a = player.inventory[fromSlot];
  const b = player.inventory[toSlot];
  if (!a || !b || a.noted || b.noted) return false;

  const pairMatch = (id1: string, id2: string): boolean =>
    (a.itemId === id1 && b.itemId === id2) || (a.itemId === id2 && b.itemId === id1);

  const otherOf = (toolId: string): string | null => {
    if (a.itemId === toolId) return b.itemId;
    if (b.itemId === toolId) return a.itemId;
    return null;
  };

  // 1. FIREMAKING: Tinderbox + Logs
  const logCandidate = otherOf('tinderbox');
  if (logCandidate) {
    const logDef = getItem(logCandidate);
    if (logDef?.firemakingLevel !== undefined && logDef.firemakingXp !== undefined) {
      const fmLvl = getSkillLevel(player, 'firemaking');
      if (fmLvl < logDef.firemakingLevel) {
        world.addChat(
          player,
          `You need a Firemaking level of ${logDef.firemakingLevel} to burn ${logDef.name.toLowerCase()}.`,
          'game'
        );
        return true;
      }
      const tileIdx = getTileIndex(player.plane, player.x, player.z);
      const flags = world.map.collision[tileIdx];
      if (world.map.buildingIds[tileIdx] !== 0) {
        world.addChat(player, "You can't light a fire indoors!", 'game');
        return true;
      }
      if (
        (flags &
          (CollisionFlag.FIRE_OCCUPIED |
            CollisionFlag.STAIRS_PORTAL |
            CollisionFlag.OBJECT_SOLID)) !==
          0 ||
        world.getFireAt(player.plane, player.x, player.z)
      ) {
        world.addChat(player, "You can't light a fire here.", 'game');
        return true;
      }

      world.playPlayerAnim(player, 'firemake', 3);
      world.sendSfx(player, 'firemake_strike', player.x, player.z);
      world.addChat(player, 'You attempt to light the logs.', 'game');
      player.activeSkilling = {
        kind: 'firemaking',
        nextTick: world.tick + 3,
        recipeId: logDef.id,
        targetX: player.x,
        targetZ: player.z,
        targetPlane: player.plane,
      };
      return true;
    }
  }

  // 2. BREAD DOUGH: Pot of Flour + Bucket of Water OR Jug of Water
  if (
    pairMatch('pot_of_flour', 'bucket_of_water') ||
    pairMatch('pot_of_flour', 'jug_of_water')
  ) {
    const waterId = a.itemId === 'pot_of_flour' ? b.itemId : a.itemId;
    const emptyWaterId = EMPTY_WATER_CONTAINER[waterId] ?? 'bucket';
    world.removeItem(player, 'pot_of_flour', 1, { noted: false });
    world.removeItem(player, waterId, 1, { noted: false });
    world.giveItem(player, 'bread_dough', 1);
    world.giveItem(player, 'pot', 1, { dropIfFull: true });
    world.giveItem(player, emptyWaterId, 1, { dropIfFull: true });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'cook_sizzle', player.x, player.z);
    world.addChat(player, 'You mix the water and flour to make some Bread dough.', 'game');
    world.notifyTutorialEvent(player, { kind: 'dough_made' });
    return true;
  }

  // 2b. SOFT CLAY: Clay + Bucket/Jug/Bowl of Water -> Soft clay!
  const waterForClay = otherOf('clay');
  if (waterForClay && EMPTY_WATER_CONTAINER[waterForClay] && getItem('soft_clay')) {
    const emptyVessel = EMPTY_WATER_CONTAINER[waterForClay];
    world.removeItem(player, 'clay', 1, { noted: false });
    world.removeItem(player, waterForClay, 1, { noted: false });
    world.giveItem(player, 'soft_clay', 1);
    world.giveItem(player, emptyVessel, 1, { dropIfFull: true });
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'water_fill', player.x, player.z);
    world.addChat(player, 'You mix the clay and water. You now have some soft, workable clay.', 'game');
    return true;
  }

  // 2c. AMULET STRINGING: Ball of Wool + Unstrung Amulet -> Strung Amulet (Crafting 4 XP!)
  const amuletCandidate = otherOf('ball_of_wool');
  if (amuletCandidate && amuletCandidate.endsWith('_amulet_u')) {
    const strungId = amuletCandidate.slice(0, -2);
    if (getItem(strungId)) {
      world.removeItem(player, 'ball_of_wool', 1, { noted: false });
      world.removeItem(player, amuletCandidate, 1, { noted: false });
      world.giveItem(player, strungId, 1);
      world.grantXp(player, 'crafting', 4);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.addChat(
        player,
        `You put some string on your ${getItem(strungId)?.name.toLowerCase() ?? strungId}.`,
        'game'
      );
      return true;
    }
  }

  // 2d. F2P MULTI-STEP COOKING & CRAFTING ASSEMBLIES (Wine, Pies, Pizzas, Studded Leather, Skull Sceptre)
  if (pairMatch('grapes', 'jug_of_water') && getItem('unfermented_wine')) {
    const cookLvl = getSkillLevel(player, 'cooking');
    if (cookLvl < 35) {
      world.addChat(player, 'You need a Cooking level of 35 to make wine.', 'game');
      return true;
    }
    world.removeItem(player, 'grapes', 1, { noted: false });
    world.removeItem(player, 'jug_of_water', 1, { noted: false });
    world.giveItem(player, 'unfermented_wine', 1);
    schedulePlayerWineFermentation(world, player.id);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'water_fill', player.x, player.z);
    world.addChat(
      player,
      'You squeeze the grapes into the jug of water to make an Unfermented wine. It will finish fermenting shortly (or click Drink/Eat to ferment now!).',
      'game'
    );
    return true;
  }

  const SIMPLE_ASSEMBLIES: readonly [string, string, string, SkillId | null, number, number][] = [
    ['pastry_dough', 'pie_dish', 'pie_shell', null, 1, 0],
    ['pie_shell', 'redberries', 'uncooked_berry_pie', null, 10, 0],
    ['pie_shell', 'cooked_meat', 'uncooked_meat_pie', null, 20, 0],
    ['pie_shell', 'cooking_apple', 'uncooked_apple_pie', null, 30, 0],
    ['pizza_base', 'tomato', 'incomplete_pizza', null, 35, 0],
    ['incomplete_pizza', 'cheese', 'uncooked_pizza', null, 35, 0],
    ['plain_pizza', 'cooked_meat', 'meat_pizza', 'cooking', 45, 26],
    ['plain_pizza', 'anchovies', 'anchovy_pizza', 'cooking', 55, 39],
    ['cake', 'chocolate_bar', 'chocolate_cake', 'cooking', 50, 30],
    ['cake', 'chocolate_dust', 'chocolate_cake', 'cooking', 50, 30],
    ['leather_body', 'steel_studs', 'studded_body', 'crafting', 41, 40],
    ['leather_chaps', 'steel_studs', 'studded_chaps', 'crafting', 44, 42],
    ['right_skull_half', 'left_skull_half', 'strange_skull', null, 1, 0],
    ['top_of_sceptre', 'bottom_of_sceptre', 'runed_sceptre', null, 1, 0],
    ['strange_skull', 'runed_sceptre', 'skull_sceptre', null, 1, 0],
  ];
  for (const [id1, id2, outId, skill, reqLvl, xp] of SIMPLE_ASSEMBLIES) {
    if (pairMatch(id1, id2) && getItem(outId)) {
      if (skill && getSkillLevel(player, skill) < reqLvl) {
        world.addChat(
          player,
          `You need level ${reqLvl} ${skill} to make that.`,
          'game'
        );
        return true;
      }
      world.removeItem(player, id1, 1, { noted: false });
      world.removeItem(player, id2, 1, { noted: false });
      world.giveItem(player, outId, 1);
      if (skill && xp > 0) world.grantXp(player, skill, xp);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.playPlayerAnim(player, 'fletch_craft', 2);
      world.addChat(
        player,
        `You combine the items to make a ${getItem(outId)?.name ?? outId}.`,
        'game'
      );
      return true;
    }
  }

  // 3. LEATHERWORKING: Needle + Leather / Hard Leather
  const leatherCandidate = otherOf('needle');
  if (leatherCandidate === 'leather' || leatherCandidate === 'hard_leather') {
    if (world.countItem(player, 'thread', { includeNoted: false }) <= 0) {
      world.addChat(player, 'You need some thread to craft leather.', 'game');
      return true;
    }
    const craftLvl = getSkillLevel(player, 'crafting');
    const qty = world.countItem(player, leatherCandidate, { includeNoted: false });
    const recipes = ALL_CRAFTING_RECIPES.filter(
      (r) => r.kind === 'leather' && r.inputItemId === leatherCandidate
    );
    const options: MakeXOption[] = recipes.map((r) => ({
      recipeId: r.id,
      itemId: r.outputItemId,
      name: getItem(r.outputItemId)?.name ?? r.outputItemId,
      levelReq: r.reqLevel,
      canMake: craftLvl >= r.reqLevel && qty > 0,
      maxQty: qty,
    }));
    openMakeX(
      world,
      player,
      { kind: 'leather', rawItemId: leatherCandidate },
      'What would you like to craft?',
      options
    );
    return true;
  }

  // 4. GEM CUTTING: Chisel + Uncut Gem
  const gemCandidate = otherOf('chisel');
  if (gemCandidate) {
    const recipe = CRAFTING_RECIPES.find(
      (r) => r.kind === 'gem' && r.inputItemId === gemCandidate
    );
    if (recipe) {
      const craftLvl = getSkillLevel(player, 'crafting');
      const qty = world.countItem(player, gemCandidate, { includeNoted: false });
      openMakeX(
        world,
        player,
        { kind: 'gem', rawItemId: gemCandidate },
        `Cut ${getItem(recipe.outputItemId)?.name ?? 'Gem'}`,
        [
          {
            recipeId: recipe.id,
            itemId: recipe.outputItemId,
            name: getItem(recipe.outputItemId)?.name ?? recipe.outputItemId,
            levelReq: recipe.reqLevel,
            canMake: craftLvl >= recipe.reqLevel && qty > 0,
            maxQty: qty,
          },
        ]
      );
      return true;
    }
  }

  // 5. FLETCHING: Knife + Logs
  const fletchLog = otherOf('knife');
  if (fletchLog) {
    const recipes = CRAFTING_RECIPES.filter(
      (r) => r.kind === 'fletch' && r.inputItemId === fletchLog
    );
    if (recipes.length > 0) {
      const fletchLvl = getSkillLevel(player, 'fletching');
      const qty = world.countItem(player, fletchLog, { includeNoted: false });
      const options: MakeXOption[] = recipes.map((r) => ({
        recipeId: r.id,
        itemId: r.outputItemId,
        name:
          r.outputQty > 1
            ? `${r.outputQty}x ${getItem(r.outputItemId)?.name ?? r.outputItemId}`
            : (getItem(r.outputItemId)?.name ?? r.outputItemId),
        levelReq: r.reqLevel,
        canMake: fletchLvl >= r.reqLevel && qty > 0,
        maxQty: qty,
      }));
      openMakeX(
        world,
        player,
        { kind: 'fletch', rawItemId: fletchLog },
        'What would you like to fletch?',
        options
      );
      return true;
    }
  }

  // 6. FLETCHING: Feather + Arrow Shaft -> Headless Arrow (batch up to 15)
  if (pairMatch('feather', 'arrow_shaft')) {
    const feathers = world.countItem(player, 'feather', { includeNoted: false });
    const shafts = world.countItem(player, 'arrow_shaft', { includeNoted: false });
    const batch = Math.min(15, feathers, shafts);
    if (batch <= 0) return true;
    world.removeItem(player, 'feather', batch, { noted: false });
    world.removeItem(player, 'arrow_shaft', batch, { noted: false });
    world.giveItem(player, 'headless_arrow', batch, { dropIfFull: true });
    world.grantXp(player, 'fletching', batch * 1.0);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'fletch_cut', player.x, player.z);
    world.addChat(player, `You attach feathers to ${batch} arrow shafts.`, 'game');
    return true;
  }

  // 7. FLETCHING: <tier>_arrowtips + Headless Arrow -> <tier>_arrow (batch up to 15)
  const tipCandidate = otherOf('headless_arrow');
  if (tipCandidate && ARROW_FLETCH_TIERS[tipCandidate]) {
    const info = ARROW_FLETCH_TIERS[tipCandidate];
    const fletchLvl = getSkillLevel(player, 'fletching');
    if (fletchLvl < info.reqLevel) {
      world.addChat(
        player,
        `You need a Fletching level of ${info.reqLevel} to make ${getItem(info.outputId)?.name.toLowerCase() ?? 'those arrows'}.`,
        'game'
      );
      return true;
    }
    const tips = world.countItem(player, tipCandidate, { includeNoted: false });
    const headless = world.countItem(player, 'headless_arrow', { includeNoted: false });
    const batch = Math.min(15, tips, headless);
    if (batch <= 0) return true;
    world.removeItem(player, tipCandidate, batch, { noted: false });
    world.removeItem(player, 'headless_arrow', batch, { noted: false });
    world.giveItem(player, info.outputId, batch, { dropIfFull: true });
    world.grantXp(player, 'fletching', batch * info.xpPerArrow);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.playPlayerAnim(player, 'fletch_craft', 2);
    world.sendSfx(player, 'fletch_cut', player.x, player.z);
    world.addChat(
      player,
      `You attach arrowtips to create ${batch} ${getItem(info.outputId)?.name.toLowerCase() ?? 'arrows'}.`,
      'game'
    );
    return true;
  }

  return false;
}

export function handleSkillingItemOnNpc(
  world: WorldHost,
  player: ServerPlayer,
  slot: number,
  npc: ServerNpc
): boolean {
  if (isBlockedOrStunned(world, player)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;

  if (stack.itemId === 'shears' && npc.archetype.isShearableSheep) {
    return tryShearSheep(world, player, npc);
  }
  if (stack.itemId === 'bucket' && npc.archetype.isDairyCow) {
    return tryMilkCow(world, player, npc);
  }
  if (stack.itemId === 'cowhide' && npc.archetype.isTanner) {
    world.faceTile(player, npc.x, npc.z);
    openTanningInterface(world, player);
    return true;
  }

  return false;
}

// ============================================================================
// INVENTORY ACTIONS (BURY BONES, SEARCH BIRD'S NEST)
// ============================================================================

export function handleBuryBones(
  world: WorldHost,
  player: ServerPlayer,
  slot: number
): boolean {
  if (player.activeTradeId || isBlockedOrStunned(world, player)) return false;
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted) return false;
  const item = getItem(stack.itemId);
  if (!item?.buryXp) return false;

  if (player.actionDelay > 0) return true;
  player.actionDelay = 2;

  world.removeItem(player, item.id, 1, { noted: false, slot });
  world.playPlayerAnim(player, 'bury', 2);
  world.sendSfx(player, 'bury_bones', player.x, player.z);
  world.grantXp(player, 'prayer', item.buryXp);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.addChat(player, `You bury the ${item.name.toLowerCase()}.`, 'game');
  return true;
}

export function handleSearchBirdsNest(
  world: WorldHost,
  player: ServerPlayer,
  slot: number
): boolean {
  if (player.activeTradeId || isBlockedOrStunned(world, player)) return false;
  if (!isValidSlot(slot, INVENTORY_SIZE)) return false;
  const stack = player.inventory[slot];
  if (!stack || stack.noted || stack.itemId !== 'birds_nest') return false;

  world.removeItem(player, 'birds_nest', 1, { noted: false, slot });
  const r = Math.random();
  let rewardId: string;
  let qty = 1;
  if (r < 0.45) {
    rewardId = rollUncutGem();
  } else if (r < 0.7) {
    rewardId = 'gold_ring';
  } else {
    rewardId = 'coins';
    qty = 50 + Math.floor(Math.random() * 201);
  }

  world.giveItem(player, rewardId, qty, { dropIfFull: true });
  world.recalcWeight(player);
  world.sendInventory(player);
  world.playPlayerAnim(player, 'open_interact', 2);
  world.sendSfx(player, 'loot_drop', player.x, player.z);
  const name = getItem(rewardId)?.name.toLowerCase() ?? rewardId;
  world.addChat(
    player,
    `You search the bird's nest and find ${qty > 1 ? `${qty} ` : 'a '}${name}!`,
    'game'
  );
  return true;
}

// ============================================================================
// PER-TICK SKILLING LOOP
// ============================================================================

export function tickSkilling(world: WorldHost, player: ServerPlayer): void {
  const task = player.activeSkilling;
  if (!task || player.dead) return;
  if (task.kind === 'home_teleport') return; // Managed by magic system
  if (world.tick < task.nextTick) return;

  if (world.tick < player.stunUntilTick && task.kind !== 'agility') {
    stopSkilling(player);
    return;
  }

  switch (task.kind) {
    case 'woodcutting':
      tickWoodcutting(world, player, task);
      break;
    case 'firemaking':
      tickFiremaking(world, player, task);
      break;
    case 'fishing':
      tickFishing(world, player, task);
      break;
    case 'cooking':
      tickCooking(world, player, task);
      break;
    case 'mining':
      tickMining(world, player, task);
      break;
    case 'smelting':
      tickSmelting(world, player, task);
      break;
    case 'smithing':
      tickSmithing(world, player, task);
      break;
    case 'spinning':
    case 'leather':
    case 'gem':
    case 'fletch':
      tickCrafting(world, player, task);
      break;
    case 'runecrafting':
      tickRunecrafting(world, player, task);
      break;
    case 'thieving':
      tickThieving(world, player, task);
      break;
    case 'agility':
      tickAgility(world, player, task);
      break;
  }
}

function tickWoodcutting(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const obj = task.objectId ? world.map.objectsById.get(task.objectId) : undefined;
  const tree = task.recipeId ? ALL_WOODCUTTING_TREES[task.recipeId] : undefined;
  if (
    !obj ||
    !tree ||
    world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED ||
    !isNearCoord(player, obj.plane, obj.x, obj.z, 2)
  ) {
    stopSkilling(player);
    return;
  }
  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is too full to hold any more logs.', 'game');
    stopSkilling(player);
    return;
  }
  const axe = findBestAxe(player);
  if (!axe || axe === 'too_low_level') {
    stopSkilling(player);
    return;
  }

  world.faceTile(player, obj.x, obj.z);
  world.playPlayerAnim(player, 'woodcut', 4);
  world.sendSfx(player, 'woodcut_chop', obj.x, obj.z);

  const wcLvl = getSkillLevel(player, 'woodcutting');
  const low = Math.max(1, Math.min(250, Math.round(tree.low * axe.mult)));
  const high = Math.max(1, Math.min(250, Math.round(tree.high * axe.mult)));
  const attempts = Number(task.meta?.attempts ?? 0) + 1;
  if (task.meta) task.meta.attempts = attempts;

  const tutorialGuarantee =
    isOnTutorialIsland(player) && player.tutorialStep === 4 && attempts >= 2;
  const success = tutorialGuarantee || osrsSkillingRoll(wcLvl, low, high);

  if (success) {
    world.giveItem(player, tree.logItemId, 1);
    world.grantXp(player, 'woodcutting', tree.xp);
    world.recalcWeight(player);
    world.sendInventory(player);
    world.addChat(
      player,
      `You get some ${getItem(tree.logItemId)?.name.toLowerCase() ?? 'logs'}.`,
      'game'
    );
    world.notifyTutorialEvent(player, { kind: 'tree_chopped' });

    // Authentic 1/256 Bird's Nest drop
    if (Math.random() < 1 / 256) {
      world.addGroundItem('birds_nest', 1, player.plane, player.x, player.z, {
        ownerPlayerId: player.id,
      });
      world.addChat(player, "A bird's nest falls out of the tree.", 'alert');
      world.sendSfx(player, 'birds_nest', player.x, player.z);
    }

    if (Math.random() < tree.depleteChance) {
      world.setObjectState(obj.id, ObjectDeltaState.DEPLETED, tree.respawnTicks);
      world.broadcastSfx(obj.plane, obj.x, obj.z, 'tree_fall', 12);
      stopSkilling(player);
      return;
    }

    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is too full to hold any more logs.', 'game');
      stopSkilling(player);
      return;
    }
  }

  task.nextTick = world.tick + 4;
}

function tickFiremaking(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const logDef = task.recipeId ? getItem(task.recipeId) : undefined;
  if (
    !logDef?.firemakingXp ||
    !hasTool(world, player, 'tinderbox') ||
    world.countItem(player, logDef.id, { includeNoted: false }) <= 0
  ) {
    stopSkilling(player);
    return;
  }

  const tileIdx = getTileIndex(player.plane, player.x, player.z);
  const flags = world.map.collision[tileIdx];
  if (
    world.map.buildingIds[tileIdx] !== 0 ||
    (flags &
      (CollisionFlag.FIRE_OCCUPIED |
        CollisionFlag.STAIRS_PORTAL |
        CollisionFlag.OBJECT_SOLID)) !==
      0 ||
    world.getFireAt(player.plane, player.x, player.z)
  ) {
    world.addChat(player, "You can't light a fire here.", 'game');
    stopSkilling(player);
    return;
  }

  const fmLvl = getSkillLevel(player, 'firemaking');
  const lit = isOnTutorialIsland(player) || osrsSkillingRoll(fmLvl, 65, 255);
  if (!lit) {
    world.playPlayerAnim(player, 'firemake', 3);
    world.sendSfx(player, 'firemake_strike', player.x, player.z);
    task.nextTick = world.tick + 3;
    return;
  }

  const fireX = player.x;
  const fireZ = player.z;
  world.removeItem(player, logDef.id, 1, { noted: false });
  const duration = 100 + Math.floor(Math.random() * 41);
  world.spawnFire(player.plane, fireX, fireZ, player.id, duration);
  world.grantXp(player, 'firemaking', logDef.firemakingXp);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.broadcastSfx(player.plane, fireX, fireZ, 'fire_ignite', 12);
  world.addChat(player, 'The fire catches and the logs begin to burn.', 'game');

  // Strict authentic OSRS auto-step priority: W -> E -> S -> N
  const stepOrder: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of stepOrder) {
    const nx = fireX + dx;
    const nz = fireZ + dz;
    if (world.canStep(player.plane, fireX, fireZ, nx, nz)) {
      player.prevX = fireX;
      player.prevZ = fireZ;
      player.midX = nx;
      player.midZ = nz;
      player.x = nx;
      player.z = nz;
      player.ran = false;
      player.path = [];
      world.faceTile(player, fireX, fireZ);
      break;
    }
  }

  world.notifyTutorialEvent(player, { kind: 'fire_lit' });
  stopSkilling(player);
}

function tickFishing(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const obj = task.objectId ? world.map.objectsById.get(task.objectId) : undefined;
  const method = task.recipeId ? ALL_FISHING_METHODS[task.recipeId] : undefined;
  if (!obj || !method || !isNearCoord(player, obj.plane, obj.x, obj.z, 2)) {
    stopSkilling(player);
    return;
  }
  if (!hasTool(world, player, method.toolItemId)) {
    stopSkilling(player);
    return;
  }
  if (
    method.baitItemId &&
    world.countItem(player, method.baitItemId, { includeNoted: false }) <= 0
  ) {
    world.addChat(player, 'You have run out of bait.', 'game');
    stopSkilling(player);
    return;
  }
  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is too full to hold any more fish.', 'game');
    stopSkilling(player);
    return;
  }

  world.faceTile(player, obj.x, obj.z);
  world.playPlayerAnim(player, method.animId, 5);

  const fishLvl = getSkillLevel(player, 'fishing');
  const attempts = Number(task.meta?.attempts ?? 0) + 1;
  if (task.meta) task.meta.attempts = attempts;

  // Authentic Level-76 Harpoon Shark Fishing (Karamja Pier & Corsair Cove harpoon spots!)
  const catches =
    method.id === 'harpoon' && getItem('raw_shark')
      ? [
          { itemId: 'raw_shark', reqLevel: 76, xp: 110, low: 3, high: 40 },
          ...method.catches,
        ]
      : method.catches;

  for (const catchDef of catches) {
    if (fishLvl < catchDef.reqLevel) continue;
    const tutorialGuarantee =
      isOnTutorialIsland(player) &&
      player.tutorialStep === 6 &&
      catchDef.itemId === 'raw_shrimps' &&
      attempts >= 2;
    if (tutorialGuarantee || osrsSkillingRoll(fishLvl, catchDef.low, catchDef.high)) {
      if (method.baitItemId) {
        world.removeItem(player, method.baitItemId, 1, { noted: false });
      }
      world.giveItem(player, catchDef.itemId, 1);
      world.grantXp(player, 'fishing', catchDef.xp);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendSfx(player, 'fish_catch', obj.x, obj.z);
      world.addChat(
        player,
        catchDef.itemId === 'raw_shark'
          ? 'You catch a raw shark!'
          : `You catch some ${getItem(catchDef.itemId)?.name.toLowerCase() ?? 'fish'}.`,
        'game'
      );
      world.notifyTutorialEvent(player, { kind: 'fish_caught', itemId: catchDef.itemId });
      break;
    }
  }

  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is full.', 'game');
    stopSkilling(player);
    return;
  }
  task.nextTick = world.tick + 5;
}

function tickCooking(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const recipe = task.recipeId ? COOKING_BY_ID.get(task.recipeId) : undefined;
  if (!recipe) {
    stopSkilling(player);
    return;
  }
  if (task.fireId !== undefined && !world.fires.has(task.fireId)) {
    world.addChat(player, 'The fire has gone out.', 'game');
    stopSkilling(player);
    return;
  }
  if (
    task.targetX !== undefined &&
    task.targetZ !== undefined &&
    !isNearCoord(player, task.targetPlane ?? player.plane, task.targetX, task.targetZ, 2)
  ) {
    stopSkilling(player);
    return;
  }
  if (world.countItem(player, recipe.rawItemId, { includeNoted: false }) <= 0) {
    stopSkilling(player);
    return;
  }

  const isRange = Boolean(task.meta?.isRange);
  const isCookOMatic = Boolean(task.meta?.isCookOMatic);
  const cookLvl = getSkillLevel(player, 'cooking');

  if (task.targetX !== undefined && task.targetZ !== undefined) {
    world.faceTile(player, task.targetX, task.targetZ);
  }
  world.playPlayerAnim(player, 'cook', 4);
  world.sendSfx(player, 'cook_sizzle', player.x, player.z);
  world.removeItem(player, recipe.rawItemId, 1, { noted: false });

  // Burn chance calculation (0% on Tutorial steps 6 & 9; Cook-o-matic -5% & noBurn - 3)
  let burnChance = 0;
  const tutorialProtected =
    isOnTutorialIsland(player) &&
    ((player.tutorialStep === 6 && recipe.cookedItemId === 'shrimps') ||
      (player.tutorialStep === 9 && recipe.cookedItemId === 'bread'));

  if (!tutorialProtected) {
    const baseNoBurn = isRange ? recipe.noBurnRange : recipe.noBurnFire;
    const effectiveNoBurn = isCookOMatic
      ? Math.max(recipe.reqLevel, baseNoBurn - 3)
      : baseNoBurn;
    if (cookLvl < effectiveNoBurn) {
      const span = Math.max(1, effectiveNoBurn - recipe.reqLevel);
      burnChance = Math.max(
        0,
        (0.45 * (effectiveNoBurn - cookLvl)) / span - (isCookOMatic ? 0.05 : 0)
      );
    }
  }

  const burned = Math.random() < burnChance;
  const foodLabel = getItem(recipe.cookedItemId)?.name.toLowerCase() ?? 'food';

  if (burned) {
    world.giveItem(player, recipe.burntItemId, 1);
    world.addChat(player, `Oops! You accidentally burn the ${foodLabel}.`, 'game');
  } else {
    world.giveItem(player, recipe.cookedItemId, 1);
    world.grantXp(player, 'cooking', recipe.xp);
    world.addChat(player, `You successfully cook the ${foodLabel}.`, 'game');
    world.notifyTutorialEvent(player, { kind: 'food_cooked', itemId: recipe.cookedItemId });
  }

  world.recalcWeight(player);
  world.sendInventory(player);

  const remaining = (task.remainingQty ?? 1) - 1;
  task.remainingQty = remaining;
  if (
    remaining <= 0 ||
    world.countItem(player, recipe.rawItemId, { includeNoted: false }) <= 0
  ) {
    stopSkilling(player);
  } else {
    task.nextTick = world.tick + 4;
  }
}

const CLAY_ROCK_DEF: MiningRockDef = {
  id: 'clay',
  name: 'Clay rocks',
  prospectText: 'This rock contains clay.',
  reqLevel: 1,
  xp: 5.0,
  low: 128,
  high: 255,
  respawnTicks: 2,
  oreItemId: 'clay',
};

function getMiningRockDef(resourceType?: string): MiningRockDef | undefined {
  const key = resourceType ?? 'copper';
  return MINING_ROCKS[key] ?? (key === 'clay' ? CLAY_ROCK_DEF : undefined);
}

function calcAltarRuneMultiplier(altarId: string, rcLvl: number): number {
  switch (altarId) {
    case 'air':
      return calcRunecraftMultiplier(rcLvl);
    case 'mind':
      return 1 + Math.floor(rcLvl / 14);
    case 'water':
      return rcLvl >= 95 ? 6 : rcLvl >= 76 ? 5 : rcLvl >= 57 ? 4 : rcLvl >= 38 ? 3 : rcLvl >= 19 ? 2 : 1;
    case 'earth':
      return rcLvl >= 78 ? 4 : rcLvl >= 52 ? 3 : rcLvl >= 26 ? 2 : 1;
    case 'fire':
      return rcLvl >= 70 ? 3 : rcLvl >= 35 ? 2 : 1;
    case 'body':
      return rcLvl >= 92 ? 3 : rcLvl >= 46 ? 2 : 1;
    default:
      return 1;
  }
}

function tickMining(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const obj = task.objectId ? world.map.objectsById.get(task.objectId) : undefined;
  const rock = task.recipeId ? getMiningRockDef(task.recipeId) : undefined;
  if (!obj || !rock || !isNearCoord(player, obj.plane, obj.x, obj.z, 2)) {
    stopSkilling(player);
    return;
  }

  if (task.meta?.mode === 'prospect') {
    if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
      world.addChat(player, 'There is currently no ore available in this rock.', 'game');
    } else {
      world.addChat(player, rock.prospectText, 'game');
      world.notifyTutorialEvent(player, { kind: 'rock_prospected', resourceType: rock.id });
    }
    stopSkilling(player);
    return;
  }

  if (world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED) {
    stopSkilling(player);
    return;
  }
  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is too full to hold any more ore.', 'game');
    stopSkilling(player);
    return;
  }
  const pick = findBestPickaxe(player);
  if (!pick || pick === 'too_low_level') {
    stopSkilling(player);
    return;
  }

  world.faceTile(player, obj.x, obj.z);
  world.playPlayerAnim(player, 'mine', pick.cycleTicks);
  world.sendSfx(player, 'mine_hit', obj.x, obj.z);

  const mineLvl = getSkillLevel(player, 'mining');
  if (osrsSkillingRoll(mineLvl, rock.low, rock.high)) {
    world.giveItem(player, rock.oreItemId, 1);
    world.grantXp(player, 'mining', rock.xp);
    world.addChat(
      player,
      `You manage to mine some ${getItem(rock.oreItemId)?.name.toLowerCase() ?? 'ore'}.`,
      'game'
    );
    world.notifyTutorialEvent(player, { kind: 'ore_mined', itemId: rock.oreItemId });

    // Authentic 1/256 random uncut gem drop on normal ores
    if (rock.id !== 'rune_essence' && Math.random() < 1 / 256) {
      const gemId = rollUncutGem();
      world.giveItem(player, gemId, 1, { dropIfFull: true });
      world.addChat(
        player,
        `You just found an ${getItem(gemId)?.name.toLowerCase() ?? 'uncut gem'}!`,
        'alert'
      );
    }

    world.recalcWeight(player);
    world.sendInventory(player);

    if (rock.respawnTicks > 0) {
      world.setObjectState(obj.id, ObjectDeltaState.DEPLETED, rock.respawnTicks);
      stopSkilling(player);
      return;
    }

    if (world.freeInventorySlots(player) <= 0) {
      world.addChat(player, 'Your inventory is full.', 'game');
      stopSkilling(player);
      return;
    }
  }

  task.nextTick = world.tick + pick.cycleTicks;
}

function tickSmelting(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const recipe = task.recipeId ? SMELTING_BY_ID.get(task.recipeId) : undefined;
  if (!recipe || maxSmeltQty(world, player, recipe) <= 0) {
    stopSkilling(player);
    return;
  }
  if (
    task.targetX !== undefined &&
    task.targetZ !== undefined &&
    !isNearCoord(player, task.targetPlane ?? player.plane, task.targetX, task.targetZ, 2)
  ) {
    stopSkilling(player);
    return;
  }

  if (task.targetX !== undefined && task.targetZ !== undefined) {
    world.faceTile(player, task.targetX, task.targetZ);
  }
  world.playPlayerAnim(player, 'smith', 4);
  world.sendSfx(player, 'furnace_smelt', player.x, player.z);

  for (const inp of recipe.inputs) {
    world.removeItem(player, inp.itemId, inp.qty, { noted: false });
  }

  if (Math.random() < recipe.successRate) {
    world.giveItem(player, recipe.barItemId, 1, { dropIfFull: true });
    world.grantXp(player, 'smithing', recipe.xp);
    world.addChat(
      player,
      `You retrieve a ${getItem(recipe.barItemId)?.name.toLowerCase() ?? 'metal bar'} from the furnace.`,
      'game'
    );
    world.notifyTutorialEvent(player, { kind: 'bar_smelted', itemId: recipe.barItemId });
  } else {
    world.addChat(
      player,
      'The iron ore is too impure and you fail to refine it.',
      'game'
    );
  }

  world.recalcWeight(player);
  world.sendInventory(player);

  const remaining = (task.remainingQty ?? 1) - 1;
  task.remainingQty = remaining;
  if (remaining <= 0 || maxSmeltQty(world, player, recipe) <= 0) {
    stopSkilling(player);
  } else {
    task.nextTick = world.tick + 4;
  }
}

function tickSmithing(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const recipe = task.recipeId ? SMITHING_BY_ID.get(task.recipeId) : undefined;
  if (!recipe || !hasTool(world, player, 'hammer')) {
    stopSkilling(player);
    return;
  }
  const anvil = task.objectId
    ? world.map.objectsById.get(task.objectId)
    : findNearestObjectByCategory(world, player, 'anvil', DEFAULT_INTERACT_REACH);
  if (
    !anvil ||
    anvil.category !== 'anvil' ||
    !isNearObject(player, anvil, DEFAULT_INTERACT_REACH)
  ) {
    stopSkilling(player);
    return;
  }
  const bars = world.countItem(player, recipe.barItemId, { includeNoted: false });
  if (bars < recipe.barsRequired) {
    stopSkilling(player);
    return;
  }

  world.playPlayerAnim(player, 'smith', 5);
  world.sendSfx(player, 'anvil_hit', player.x, player.z);
  world.removeItem(player, recipe.barItemId, recipe.barsRequired, { noted: false });
  world.giveItem(player, recipe.outputItemId, recipe.outputQty, { dropIfFull: true });
  world.grantXp(player, 'smithing', recipe.xp);
  world.recalcWeight(player);
  world.sendInventory(player);

  const outName = getItem(recipe.outputItemId)?.name.toLowerCase() ?? recipe.outputItemId;
  world.addChat(
    player,
    `You hammer the ${recipe.tier} and make ${recipe.outputQty > 1 ? `${recipe.outputQty} ` : 'a '}${outName}.`,
    'game'
  );
  world.notifyTutorialEvent(player, { kind: 'item_smithed', itemId: recipe.outputItemId });

  const remaining = (task.remainingQty ?? 1) - 1;
  task.remainingQty = remaining;
  if (
    remaining <= 0 ||
    world.countItem(player, recipe.barItemId, { includeNoted: false }) < recipe.barsRequired
  ) {
    stopSkilling(player);
  } else {
    task.nextTick = world.tick + 5;
  }
}

function tickCrafting(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const recipe: CraftingRecipe | undefined = task.recipeId
    ? CRAFTING_BY_ID.get(task.recipeId)
    : undefined;
  if (!recipe) {
    stopSkilling(player);
    return;
  }
  if (world.countItem(player, recipe.inputItemId, { includeNoted: false }) <= 0) {
    stopSkilling(player);
    return;
  }
  if (
    task.kind === 'spinning' &&
    task.targetX !== undefined &&
    task.targetZ !== undefined &&
    !isNearCoord(player, task.targetPlane ?? player.plane, task.targetX, task.targetZ, 2)
  ) {
    stopSkilling(player);
    return;
  }
  if (task.kind === 'leather') {
    if (
      !hasTool(world, player, 'needle') ||
      world.countItem(player, 'thread', { includeNoted: false }) <= 0
    ) {
      world.addChat(player, 'You have run out of thread.', 'game');
      stopSkilling(player);
      return;
    }
  }
  if (task.kind === 'gem' && !hasTool(world, player, 'chisel')) {
    stopSkilling(player);
    return;
  }
  if (task.kind === 'fletch' && !hasTool(world, player, 'knife')) {
    stopSkilling(player);
    return;
  }

  const cycleTicks = task.kind === 'gem' ? 2 : 3;
  world.playPlayerAnim(player, task.kind === 'spinning' ? 'spin_wheel' : 'fletch_craft', cycleTicks);
  const sfx =
    task.kind === 'spinning'
      ? 'spin_wheel'
      : task.kind === 'gem'
        ? 'chisel_gem'
        : task.kind === 'fletch'
          ? 'fletch_cut'
          : 'craft_leather';
  world.sendSfx(player, sfx, player.x, player.z);

  world.removeItem(player, recipe.inputItemId, 1, { noted: false });
  world.giveItem(player, recipe.outputItemId, recipe.outputQty, { dropIfFull: true });

  if (task.kind === 'leather') {
    player.threadUses++;
    if (player.threadUses >= 5) {
      player.threadUses = 0;
      world.removeItem(player, 'thread', 1, { noted: false });
      world.addChat(player, 'You use up a reel of thread.', 'game');
    }
  }

  if (recipe.xp > 0) {
    world.grantXp(player, recipe.skill, recipe.xp);
  }
  world.recalcWeight(player);
  world.sendInventory(player);

  const outName = getItem(recipe.outputItemId)?.name.toLowerCase() ?? recipe.outputItemId;
  world.addChat(
    player,
    task.kind === 'gem'
      ? `You cut the ${outName}.`
      : `You make ${recipe.outputQty > 1 ? `${recipe.outputQty} ` : 'a '}${outName}.`,
    'game'
  );

  const remaining = (task.remainingQty ?? 1) - 1;
  task.remainingQty = remaining;
  if (
    remaining <= 0 ||
    world.countItem(player, recipe.inputItemId, { includeNoted: false }) <= 0
  ) {
    stopSkilling(player);
  } else {
    task.nextTick = world.tick + cycleTicks;
  }
}

function tickRunecrafting(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const obj = task.objectId ? world.map.objectsById.get(task.objectId) : undefined;
  if (
    !obj ||
    obj.category !== 'runecraft_altar' ||
    !isNearObject(player, obj, DEFAULT_INTERACT_REACH)
  ) {
    stopSkilling(player);
    return;
  }
  const altar = getRunecraftAltarDef(task.recipeId ?? 'air');
  const rcLvl = getSkillLevel(player, 'runecrafting');
  if (rcLvl < altar.reqLevel) {
    world.addChat(
      player,
      `You need a Runecrafting level of ${altar.reqLevel} to craft runes at the ${altar.name}.`,
      'game'
    );
    stopSkilling(player);
    return;
  }
  const essCount = world.countItem(player, 'rune_essence', { includeNoted: false });
  if (essCount <= 0) {
    stopSkilling(player);
    return;
  }
  const mult = calcAltarRuneMultiplier(altar.id, rcLvl);
  const totalRunes = essCount * mult;
  const runeHeadroom = getInventoryStackHeadroom(player, altar.runeId, false);
  if (runeHeadroom.hasStack && totalRunes > runeHeadroom.headroom) {
    world.addChat(player, 'You cannot hold any more of those runes.', 'game');
    stopSkilling(player);
    return;
  }
  const runeName = getItem(altar.runeId)?.name ?? `${altar.id} rune`;

  world.removeItem(player, 'rune_essence', essCount, { noted: false });
  world.giveItem(player, altar.runeId, totalRunes, { dropIfFull: true });
  world.grantXp(player, 'runecrafting', essCount * altar.xpPerEssence);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.playPlayerAnim(player, 'attack_magic', 2);
  world.sendSfx(player, 'runecraft_bind', player.x, player.z);
  world.addChat(
    player,
    `You bind the temple's power into ${totalRunes} ${runeName}${totalRunes === 1 ? '' : 's'}!`,
    'game'
  );
  stopSkilling(player);
}

function tickThieving(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  if (task.meta?.mode === 'pickpocket') {
    const npcId = Number(task.meta.npcId);
    const npc = world.getNpcById(npcId);
    if (
      !npc ||
      npc.dead ||
      !npc.archetype.pickpocket ||
      !isNearNpc(player, npc, DEFAULT_INTERACT_REACH)
    ) {
      stopSkilling(player);
      return;
    }
    const pp = npc.archetype.pickpocket;
    const thiefLvl = getSkillLevel(player, 'thieving');

    if (osrsSkillingRoll(thiefLvl, pp.low, pp.high)) {
      const coinInfo = getInventoryStackHeadroom(player, 'coins', false);
      const grantCoins = coinInfo.hasStack
        ? Math.min(pp.coins, coinInfo.headroom)
        : pp.coins;
      if (grantCoins > 0) {
        world.giveItem(player, 'coins', grantCoins, { dropIfFull: true });
      }
      world.grantXp(player, 'thieving', pp.xp);
      world.recalcWeight(player);
      world.sendInventory(player);
      world.sendSfx(player, 'pickpocket_ok', player.x, player.z);
      world.addChat(
        player,
        `You pick the ${npc.archetype.name.toLowerCase()}'s pocket and find ${pp.coins} coins.`,
        'game'
      );
    } else {
      world.faceTile(npc, player.x, player.z);
      world.playNpcAnim(npc, 'attack_crush', 2);
      world.queueOverhead(
        {
          entityKind: 1,
          entityId: npc.id,
          color: 0,
          effect: 0,
          text: pp.shout,
        },
        npc.plane,
        npc.x,
        npc.z
      );
      dealSkillingDamage(world, player, pp.failDamage);
      player.stunUntilTick = world.tick + pp.stunTicks;
      world.playPlayerAnim(player, 'stun', pp.stunTicks);
      world.sendSfx(player, 'thieving_stun', player.x, player.z);
      world.addChat(player, "You've been stunned!", 'game');
    }
    stopSkilling(player);
    return;
  }

  // Market stall steal
  const obj = task.objectId ? world.map.objectsById.get(task.objectId) : undefined;
  const stall = task.recipeId ? MARKET_STALLS[task.recipeId] : undefined;
  if (
    !obj ||
    !stall ||
    world.getObjectState(obj.id) === ObjectDeltaState.DEPLETED ||
    !isNearCoord(player, obj.plane, obj.x, obj.z, 2)
  ) {
    stopSkilling(player);
    return;
  }

  // Check nearby Guards within 4 tiles with direct LOS
  const nearbyNpcs = world.getNearbyNpcs(player.plane, player.x, player.z, 4);
  const guard = nearbyNpcs.find(
    (n) =>
      !n.dead &&
      n.typeId === 'guard' &&
      Math.max(Math.abs(n.x - player.x), Math.abs(n.z - player.z)) <= 4 &&
      world.hasLineOfSight(player.plane, n.x, n.z, player.x, player.z)
  );
  if (guard) {
    world.faceTile(guard, player.x, player.z);
    world.playNpcAnim(guard, 'attack_slash', 2);
    world.queueOverhead(
      {
        entityKind: 1,
        entityId: guard.id,
        color: 1,
        effect: 0,
        text: 'Hey! Get your hands off there!',
      },
      guard.plane,
      guard.x,
      guard.z
    );
    const dmg = 1 + Math.floor(Math.random() * 2);
    dealSkillingDamage(world, player, dmg);
    world.sendSfx(player, 'thieving_stun', player.x, player.z);
    world.addChat(player, 'A nearby Guard catches you red-handed!', 'alert');
    stopSkilling(player);
    return;
  }

  if (world.freeInventorySlots(player) <= 0) {
    world.addChat(player, 'Your inventory is full.', 'game');
    stopSkilling(player);
    return;
  }

  const lootId = stall.rollLoot();
  world.giveItem(player, lootId, 1);
  world.grantXp(player, 'thieving', stall.xp);
  world.setObjectState(obj.id, ObjectDeltaState.DEPLETED, stall.respawnTicks);
  world.recalcWeight(player);
  world.sendInventory(player);
  world.sendSfx(player, 'pickpocket_ok', obj.x, obj.z);
  world.addChat(
    player,
    `You steal a ${getItem(lootId)?.name.toLowerCase() ?? lootId} from the stall.`,
    'game'
  );
  stopSkilling(player);
}

function tickAgility(
  world: WorldHost,
  player: ServerPlayer,
  task: ActiveSkillingTask
): void {
  const ag = task.recipeId ? AGILITY_BY_ID[task.recipeId] : undefined;
  if (!ag) {
    stopSkilling(player);
    return;
  }

  // Low-level Draynor rooftop fail check (15% at Lvl 10 -> 0% at Lvl 30)
  if (ag.canFail) {
    const agiLvl = getSkillLevel(player, 'agility');
    const failChance = agiLvl >= 30 ? 0 : (0.15 * (30 - agiLvl)) / 20;
    if (Math.random() < failChance) {
      let landX: number = DRAYNOR_SPAWN.x;
      let landZ: number = DRAYNOR_SPAWN.z;
      if (isWalkableTile(world.map, 0, ag.startX, ag.startZ)) {
        landX = ag.startX;
        landZ = ag.startZ;
      } else {
        outer: for (let r = 1; r <= 3; r++) {
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (isWalkableTile(world.map, 0, ag.startX + dx, ag.startZ + dz)) {
                landX = ag.startX + dx;
                landZ = ag.startZ + dz;
                break outer;
              }
            }
          }
        }
      }
      world.teleportPlayer(player, 0, landX, landZ);
      dealSkillingDamage(world, player, 2);
      world.sendSfx(player, 'agility_fail', landX, landZ);
      world.addChat(player, 'You lose your footing and tumble off the rooftop!', 'game');
      player.draynorLapStage = 0;
      stopSkilling(player);
      return;
    }
  }

  world.teleportPlayer(player, ag.endPlane, ag.endX, ag.endZ);
  world.grantXp(player, 'agility', ag.xp);
  world.sendSfx(player, 'agility_complete', ag.endX, ag.endZ);

  if (ag.course === 'draynor') {
    player.draynorLapStage++;
  } else {
    player.lumbridgeLapStage++;
  }

  if (ag.isLapEnd) {
    world.addChat(
      player,
      `You completed a lap of the ${ag.course === 'draynor' ? 'Draynor Rooftop' : 'Lumbridge River'} Agility course!`,
      'game'
    );
    if (ag.course === 'draynor') {
      player.draynorLapStage = 0;
      // 1/5 chance to spawn a Mark of Grace on Draynor Rooftop lap completion!
      if (Math.random() < 0.2) {
        world.addGroundItem('mark_of_grace', 1, ag.endPlane, ag.endX, ag.endZ, {
          ownerPlayerId: player.id,
        });
        world.addChat(player, 'A Mark of Grace appears on the ground!', 'alert');
        world.sendSfx(player, 'birds_nest', ag.endX, ag.endZ);
      }
    } else {
      player.lumbridgeLapStage = 0;
    }
  }

  stopSkilling(player);
}
