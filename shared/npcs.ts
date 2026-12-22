// Authentic 2007 OSRS NPC Bestiary (229 F2P archetypes: 105 core + 124 F2P expansion, dense Uint8-safe typeIndex 0..228!)
// & Hand-Authored Multi-Plane Spawns aggregated from all 11 `shared/regions/*.ts` modules!

import { Plane } from './types.js';
import { registerF2pNpcExpansion } from './npcs_f2p_expansion.js';
import { registerBonusNpcExpansion } from './bonus_expansion.js';
import { registerWave6NpcExpansion } from './wave6_endgame.js';
import { ALL_REGION_NPC_SPAWNS } from './regions/index.js';

export interface DropEntry {
  itemId: string;
  minQty: number;
  maxQty: number;
  weight: number;
}

export interface PickpocketDef {
  reqLevel: number;
  xp: number;
  coins: number;
  low: number;
  high: number;
  stunTicks: number;
  failDamage: number;
  shout: string;
}

export interface NpcArchetype {
  typeId: string;
  typeIndex: number;
  name: string;
  examine: string;
  modelId: string;
  scale?: number;
  combatLevel: number;
  maxHp: number;
  size: 1 | 2;
  attack: number;
  strength: number;
  defence: number;
  magic: number;
  ranged: number;
  stabDef: number;
  slashDef: number;
  crushDef: number;
  magicDef: number;
  rangedDef: number;
  maxHit: number;
  attackSpeed: number;
  attackStyle: 'melee' | 'magic' | 'ranged';
  attackRange: number;
  aggressive: boolean;
  aggroRadius: number;
  wanderRadius: number;
  respawnTicks: number;
  undead?: boolean;
  alwaysAggressive?: boolean;
  actions: string[];
  guaranteedDrops?: { itemId: string; minQty: number; maxQty: number }[];
  rareDrops?: DropEntry[];
  pickpocket?: PickpocketDef;
  shopId?: string;
  dialogueId?: string;
  isBanker?: boolean;
  isGeClerk?: boolean;
  isTanner?: boolean;
  isDairyCow?: boolean;
  isShearableSheep?: boolean;
  isShipCharter?: boolean;
  questBossId?: string;
}

type RawNpcArchetype = Omit<
  NpcArchetype,
  | 'typeIndex'
  | 'stabDef'
  | 'slashDef'
  | 'crushDef'
  | 'magicDef'
  | 'rangedDef'
  | 'attackRange'
  | 'aggressive'
  | 'aggroRadius'
  | 'wanderRadius'
  | 'respawnTicks'
  | 'attackStyle'
  | 'attackSpeed'
  | 'maxHit'
  | 'attack'
  | 'strength'
  | 'defence'
  | 'magic'
  | 'ranged'
> & {
  attack?: number;
  strength?: number;
  defence?: number;
  magic?: number;
  ranged?: number;
  stabDef?: number;
  slashDef?: number;
  crushDef?: number;
  magicDef?: number;
  rangedDef?: number;
  maxHit?: number;
  attackSpeed?: number;
  attackStyle?: 'melee' | 'magic' | 'ranged';
  attackRange?: number;
  aggressive?: boolean;
  aggroRadius?: number;
  wanderRadius?: number;
  respawnTicks?: number;
};

const RAW_ARCHETYPES: RawNpcArchetype[] = [
  // === 1. MONSTERS & COMBATABLE NPCS ===
  {
    typeId: 'chicken',
    name: 'Chicken',
    examine: 'Yep. Definitely a chicken.',
    modelId: 'chicken',
    combatLevel: 1,
    maxHp: 3,
    size: 1,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    stabDef: -42, slashDef: -42, crushDef: -42, magicDef: -42, rangedDef: -42,
    maxHit: 1, attackSpeed: 4, wanderRadius: 4, respawnTicks: 25,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'bones', minQty: 1, maxQty: 1 },
      { itemId: 'raw_chicken', minQty: 1, maxQty: 1 },
      { itemId: 'feather', minQty: 5, maxQty: 15 },
    ],
  },
  {
    typeId: 'giant_rat',
    name: 'Giant rat',
    examine: 'Overgrown rodent with sharp teeth.',
    modelId: 'giant_rat',
    combatLevel: 3,
    maxHp: 5,
    size: 1,
    attack: 2, strength: 2, defence: 2, magic: 1, ranged: 1,
    // Authentic OSRS Wiki -21 defence bonuses so lvl-1 Tutorial melee/ranged kills feel crisp!
    stabDef: -21, slashDef: -21, crushDef: -21, magicDef: -21, rangedDef: -21,
    maxHit: 1, attackSpeed: 4, wanderRadius: 3, respawnTicks: 25,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'bones', minQty: 1, maxQty: 1 },
      { itemId: 'raw_rat_meat', minQty: 1, maxQty: 1 },
    ],
  },
  {
    typeId: 'goblin',
    name: 'Goblin',
    examine: 'An ugly green creature.',
    modelId: 'goblin',
    combatLevel: 2,
    maxHp: 5,
    size: 1,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    stabDef: -15, slashDef: -15, crushDef: -15, magicDef: -15, rangedDef: -15,
    maxHit: 1, attackSpeed: 4, wanderRadius: 5, respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 1, maxQty: 24, weight: 40 },
      { itemId: 'goblin_mail', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'bronze_spear', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'wooden_shield', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'air_rune', minQty: 3, maxQty: 9, weight: 10 },
      { itemId: 'water_rune', minQty: 3, maxQty: 6, weight: 8 },
      { itemId: 'body_rune', minQty: 2, maxQty: 7, weight: 8 },
      { itemId: 'spinach_roll', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'earth_talisman', minQty: 1, maxQty: 1, weight: 4 },
    ],
  },
  {
    typeId: 'goblin_lvl5',
    name: 'Goblin',
    examine: 'A tougher goblin armed for a fight.',
    modelId: 'goblin_lvl5',
    combatLevel: 5,
    maxHp: 8,
    size: 1,
    attack: 3, strength: 3, defence: 3, magic: 1, ranged: 1,
    maxHit: 1, attackSpeed: 4, wanderRadius: 5, respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 5, maxQty: 28, weight: 40 },
      { itemId: 'goblin_mail', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'bronze_sq_shield', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'bronze_spear', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'mind_rune', minQty: 4, maxQty: 9, weight: 12 },
      { itemId: 'chefs_hat', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'spinach_roll', minQty: 1, maxQty: 1, weight: 6 },
    ],
  },
  {
    typeId: 'cow',
    name: 'Cow',
    examine: 'Converts grass to beef and leather.',
    modelId: 'cow',
    combatLevel: 2,
    maxHp: 8,
    size: 2,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    stabDef: -21, slashDef: -21, crushDef: -21, magicDef: -21, rangedDef: -21,
    maxHit: 1, attackSpeed: 4, wanderRadius: 5, respawnTicks: 35,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'bones', minQty: 1, maxQty: 1 },
      { itemId: 'cowhide', minQty: 1, maxQty: 1 },
      { itemId: 'raw_beef', minQty: 1, maxQty: 1 },
    ],
  },
  {
    typeId: 'dairy_cow',
    name: 'Dairy cow',
    examine: 'A friendly cow ready to be milked with a bucket.',
    modelId: 'cow',
    combatLevel: 0,
    maxHp: 8,
    size: 2,
    wanderRadius: 2,
    isDairyCow: true,
    actions: ['Milk', 'Examine'],
  },
  {
    typeId: 'sheep',
    name: 'Sheep',
    examine: 'Fluffy wool ready for shearing.',
    modelId: 'sheep_woolly',
    combatLevel: 0,
    maxHp: 5,
    size: 1,
    wanderRadius: 4,
    isShearableSheep: true,
    actions: ['Shear', 'Examine'],
  },
  {
    typeId: 'giant_spider',
    name: 'Giant spider',
    examine: 'I think this spider has been eating adventurers.',
    modelId: 'giant_spider',
    combatLevel: 2,
    maxHp: 5,
    size: 2,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    maxHit: 1, attackSpeed: 4, wanderRadius: 4, respawnTicks: 30,
    actions: ['Attack', 'Examine'],
  },
  {
    typeId: 'man',
    name: 'Man',
    examine: "One of Gielinor's citizens.",
    modelId: 'man',
    combatLevel: 2,
    maxHp: 7,
    size: 1,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    maxHit: 1, attackSpeed: 4, wanderRadius: 5, respawnTicks: 35,
    actions: ['Talk-to', 'Attack', 'Pickpocket', 'Examine'],
    dialogueId: 'citizen',
    pickpocket: { reqLevel: 1, xp: 8.0, coins: 3, low: 180, high: 240, stunTicks: 4, failDamage: 1, shout: "What do you think you're doing?" },
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 3, maxQty: 25, weight: 55 },
      { itemId: 'bronze_med_helm', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'air_rune', minQty: 4, maxQty: 9, weight: 15 },
      { itemId: 'earth_rune', minQty: 4, maxQty: 7, weight: 10 },
      { itemId: 'fire_rune', minQty: 4, maxQty: 7, weight: 10 },
    ],
  },
  {
    typeId: 'woman',
    name: 'Woman',
    examine: "One of Gielinor's citizens.",
    modelId: 'woman',
    combatLevel: 2,
    maxHp: 7,
    size: 1,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    maxHit: 1, attackSpeed: 4, wanderRadius: 5, respawnTicks: 35,
    actions: ['Talk-to', 'Attack', 'Pickpocket', 'Examine'],
    dialogueId: 'citizen',
    pickpocket: { reqLevel: 1, xp: 8.0, coins: 3, low: 180, high: 240, stunTicks: 4, failDamage: 1, shout: "What do you think you're doing?" },
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 3, maxQty: 25, weight: 60 },
      { itemId: 'bronze_med_helm', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'mind_rune', minQty: 4, maxQty: 9, weight: 15 },
      { itemId: 'water_rune', minQty: 4, maxQty: 7, weight: 15 },
    ],
  },
  {
    typeId: 'farmer',
    name: 'Farmer',
    examine: 'A hardworking farmer.',
    modelId: 'farmer',
    combatLevel: 7,
    maxHp: 12,
    size: 1,
    attack: 5, strength: 5, defence: 5, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, wanderRadius: 4, respawnTicks: 40,
    actions: ['Talk-to', 'Attack', 'Pickpocket', 'Examine'],
    dialogueId: 'farmer',
    pickpocket: { reqLevel: 10, xp: 14.5, coins: 9, low: 150, high: 240, stunTicks: 5, failDamage: 1, shout: 'Cor blimey mate, what are ye doing in me pockets?' },
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'coins', minQty: 5, maxQty: 20, weight: 100 }],
  },
  {
    typeId: 'skeleton_warlock',
    name: 'Skeleton warlock',
    examine: 'An undead guardian of the stolen skull!',
    modelId: 'skeleton',
    combatLevel: 7,
    maxHp: 13,
    size: 1,
    attack: 5, strength: 5, defence: 5, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, aggressive: true, aggroRadius: 5, wanderRadius: 3, respawnTicks: 45,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
  },
  {
    typeId: 'dark_wizard_lvl7',
    name: 'Dark wizard',
    examine: 'He works with the dark arts of magic.',
    modelId: 'dark_wizard',
    combatLevel: 7,
    maxHp: 12,
    size: 1,
    attack: 1, strength: 1, defence: 5, magic: 10, ranged: 1,
    maxHit: 4, attackSpeed: 5, attackStyle: 'magic', attackRange: 8,
    aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'air_rune', minQty: 5, maxQty: 18, weight: 20 },
      { itemId: 'water_rune', minQty: 5, maxQty: 18, weight: 20 },
      { itemId: 'earth_rune', minQty: 5, maxQty: 18, weight: 15 },
      { itemId: 'mind_rune', minQty: 5, maxQty: 14, weight: 15 },
      { itemId: 'chaos_rune', minQty: 2, maxQty: 5, weight: 8 },
      { itemId: 'nature_rune', minQty: 2, maxQty: 4, weight: 6 },
      { itemId: 'black_wizard_hat', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_wizard_robe', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'wizard_robe_bottom', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_med_helm', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'staff_of_air', minQty: 1, maxQty: 1, weight: 4 },
    ],
  },
  {
    typeId: 'dark_wizard_lvl20',
    name: 'Dark wizard',
    examine: 'A dangerous dark sorcerer.',
    modelId: 'dark_wizard',
    combatLevel: 20,
    maxHp: 24,
    size: 1,
    attack: 1, strength: 1, defence: 14, magic: 18, ranged: 1,
    maxHit: 6, attackSpeed: 5, attackStyle: 'magic', attackRange: 8,
    aggressive: true, aggroRadius: 5, wanderRadius: 3, respawnTicks: 50,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'fire_rune', minQty: 8, maxQty: 20, weight: 22 },
      { itemId: 'chaos_rune', minQty: 3, maxQty: 8, weight: 18 },
      { itemId: 'nature_rune', minQty: 2, maxQty: 6, weight: 14 },
      { itemId: 'law_rune', minQty: 1, maxQty: 3, weight: 10 },
      { itemId: 'black_wizard_hat', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'black_wizard_robe', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'wizard_robe_bottom', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'black_axe', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'staff_of_air', minQty: 1, maxQty: 1, weight: 12 },
    ],
  },
  {
    typeId: 'al_kharid_warrior',
    name: 'Al-Kharid warrior',
    examine: 'A proud desert soldier of the Emir.',
    modelId: 'al_kharid_warrior',
    combatLevel: 9,
    maxHp: 19,
    size: 1,
    attack: 7, strength: 5, defence: 4, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Pickpocket', 'Examine'],
    pickpocket: { reqLevel: 25, xp: 26.0, coins: 18, low: 110, high: 235, stunTicks: 5, failDamage: 2, shout: 'Hands off, thief!' },
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 5, maxQty: 30, weight: 55 },
      { itemId: 'iron_scimitar', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'steel_scimitar', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'uncut_sapphire', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'uncut_emerald', minQty: 1, maxQty: 1, weight: 7 },
    ],
  },
  {
    typeId: 'barbarian',
    name: 'Barbarian',
    examine: 'A fierce warrior from Gunnarsgrunn.',
    modelId: 'barbarian',
    combatLevel: 10,
    maxHp: 18,
    size: 1,
    attack: 8, strength: 8, defence: 5, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, wanderRadius: 5, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 5, maxQty: 25, weight: 45 },
      { itemId: 'bronze_axe', minQty: 1, maxQty: 1, weight: 15 },
      { itemId: 'iron_axe', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'cooked_meat', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'tin_ore', minQty: 1, maxQty: 1, weight: 10 },
    ],
  },
  {
    typeId: 'scorpion',
    name: 'Scorpion',
    examine: 'A venomous arachnid.',
    modelId: 'scorpion',
    combatLevel: 14,
    maxHp: 17,
    size: 1,
    attack: 11, strength: 11, defence: 11, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
  },
  {
    typeId: 'guard',
    name: 'Guard',
    examine: 'He tries to keep order around here.',
    modelId: 'guard',
    combatLevel: 21,
    maxHp: 22,
    size: 1,
    attack: 19, strength: 18, defence: 14, magic: 1, ranged: 1,
    stabDef: 18, slashDef: 25, crushDef: 19, rangedDef: 20,
    maxHit: 3, attackSpeed: 4, wanderRadius: 4, respawnTicks: 45,
    actions: ['Attack', 'Pickpocket', 'Examine'],
    pickpocket: { reqLevel: 40, xp: 46.8, coins: 30, low: 85, high: 225, stunTicks: 5, failDamage: 2, shout: 'Hey! What do you think you are doing?' },
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 4, maxQty: 30, weight: 50 },
      { itemId: 'iron_dagger', minQty: 1, maxQty: 1, weight: 15 },
      { itemId: 'iron_arrow', minQty: 3, maxQty: 8, weight: 15 },
      { itemId: 'chaos_rune', minQty: 1, maxQty: 3, weight: 10 },
      { itemId: 'nature_rune', minQty: 1, maxQty: 2, weight: 10 },
      { itemId: 'body_talisman', minQty: 1, maxQty: 1, weight: 4 },
    ],
  },
  {
    typeId: 'white_knight',
    name: 'White Knight',
    examine: 'A noble defender of Falador in gleaming plate.',
    modelId: 'white_knight',
    combatLevel: 36,
    maxHp: 38,
    size: 1,
    attack: 29, strength: 28, defence: 30, magic: 1, ranged: 1,
    stabDef: 35, slashDef: 38, crushDef: 34, rangedDef: 32,
    maxHit: 4, attackSpeed: 4, wanderRadius: 4, respawnTicks: 50,
    actions: ['Talk-to', 'Attack', 'Examine'],
    dialogueId: 'white_knight',
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 20, maxQty: 75, weight: 40 },
      { itemId: 'iron_bar', minQty: 1, maxQty: 2, weight: 18 },
      { itemId: 'steel_sword', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'mithril_arrow', minQty: 5, maxQty: 12, weight: 14 },
      { itemId: 'law_rune', minQty: 1, maxQty: 3, weight: 14 },
    ],
  },
  {
    typeId: 'skeleton',
    name: 'Skeleton',
    examine: 'A rattling pile of animated bones.',
    modelId: 'skeleton',
    combatLevel: 22,
    maxHp: 29,
    size: 1,
    attack: 17, strength: 17, defence: 17, magic: 1, ranged: 1,
    stabDef: 5, slashDef: 5, crushDef: -5, rangedDef: 5,
    maxHit: 3, attackSpeed: 4, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 45,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 8, maxQty: 40, weight: 38 },
      { itemId: 'iron_arrow', minQty: 5, maxQty: 12, weight: 18 },
      { itemId: 'steel_arrow', minQty: 3, maxQty: 8, weight: 12 },
      { itemId: 'air_rune', minQty: 8, maxQty: 18, weight: 12 },
      { itemId: 'chaos_rune', minQty: 2, maxQty: 5, weight: 10 },
      { itemId: 'nature_rune', minQty: 2, maxQty: 4, weight: 6 },
      { itemId: 'uncut_sapphire', minQty: 1, maxQty: 1, weight: 4 },
    ],
  },
  {
    typeId: 'hill_giant',
    name: 'Hill Giant',
    examine: 'A towering, foul-tempered giant swinging a huge club.',
    modelId: 'hill_giant',
    combatLevel: 28,
    maxHp: 35,
    size: 2,
    attack: 18, strength: 22, defence: 26, magic: 1, ranged: 1,
    maxHit: 4, attackSpeed: 6, aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 50,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 15, maxQty: 88, weight: 32 },
      { itemId: 'limpwurt_root', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'steel_longsword', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'steel_platelegs', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'mithril_dagger', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'law_rune', minQty: 2, maxQty: 4, weight: 10 },
      { itemId: 'nature_rune', minQty: 3, maxQty: 6, weight: 8 },
      { itemId: 'spinach_roll', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'body_talisman', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'death_rune', minQty: 2, maxQty: 3, weight: 3 },
      { itemId: 'uncut_ruby', minQty: 1, maxQty: 1, weight: 3 },
    ],
  },
  {
    typeId: 'moss_giant',
    name: 'Moss giant',
    examine: 'His beard seems to have a life of its own.',
    modelId: 'moss_giant',
    combatLevel: 42,
    maxHp: 60,
    size: 2,
    attack: 30, strength: 30, defence: 30, magic: 1, ranged: 1,
    maxHit: 6, attackSpeed: 6, aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 55,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 35, maxQty: 160, weight: 32 },
      { itemId: 'steel_kiteshield', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'black_sq_shield', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'mithril_sword', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'nature_rune', minQty: 6, maxQty: 12, weight: 16 },
      { itemId: 'law_rune', minQty: 3, maxQty: 6, weight: 12 },
      { itemId: 'death_rune', minQty: 3, maxQty: 5, weight: 8 },
      { itemId: 'spinach_roll', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'coal', minQty: 1, maxQty: 2, weight: 6 },
      { itemId: 'body_talisman', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'uncut_diamond', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'mud_battlestaff', minQty: 1, maxQty: 1, weight: 1 },
    ],
  },
  {
    typeId: 'count_draynor',
    name: 'Count Draynor',
    examine: 'An ancient vampyre terrorising Draynor Village! Bring Garlic, Stake & Hammer.',
    modelId: 'count_draynor',
    combatLevel: 34,
    maxHp: 35,
    size: 1,
    attack: 28, strength: 28, defence: 24, magic: 1, ranged: 1,
    maxHit: 5, attackSpeed: 4, aggressive: true, alwaysAggressive: true, aggroRadius: 8, wanderRadius: 4, respawnTicks: 80,
    undead: true,
    questBossId: 'vampyre_slayer',
    actions: ['Attack', 'Examine'],
  },
  {
    typeId: 'lesser_demon',
    name: 'Lesser demon',
    examine: 'A towering crimson fiend from the abyss.',
    modelId: 'lesser_demon',
    combatLevel: 82,
    maxHp: 81,
    size: 2,
    attack: 68, strength: 70, defence: 71, magic: 1, ranged: 1,
    magicDef: -10,
    maxHit: 8, attackSpeed: 4, aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 60,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 120, maxQty: 450, weight: 36 },
      { itemId: 'steel_full_helm', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'steel_scimitar', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'black_med_helm', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'mithril_chainbody', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'mithril_sq_shield', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'fire_rune', minQty: 30, maxQty: 60, weight: 12 },
      { itemId: 'chaos_rune', minQty: 10, maxQty: 20, weight: 10 },
      { itemId: 'death_rune', minQty: 3, maxQty: 6, weight: 6 },
      { itemId: 'jug_of_wine', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'fire_talisman', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'uncut_diamond', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'rune_med_helm', minQty: 1, maxQty: 1, weight: 2 },
    ],
  },
  {
    typeId: 'greater_demon',
    name: 'Greater demon',
    examine: 'A terrifying horned winged fiend prowling the Wilderness lava.',
    modelId: 'greater_demon',
    combatLevel: 92,
    maxHp: 87,
    size: 2,
    attack: 76, strength: 78, defence: 81, magic: 1, ranged: 1,
    magicDef: -10,
    maxHit: 10, attackSpeed: 4, aggressive: true, aggroRadius: 6, wanderRadius: 5, respawnTicks: 65,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 220, maxQty: 680, weight: 34 },
      { itemId: 'steel_2h_sword', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'steel_battleaxe', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'black_scimitar', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_2h_sword', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'mithril_kiteshield', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'adamant_platelegs', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'fire_rune', minQty: 50, maxQty: 90, weight: 10 },
      { itemId: 'chaos_rune', minQty: 15, maxQty: 30, weight: 10 },
      { itemId: 'death_rune', minQty: 5, maxQty: 10, weight: 8 },
      { itemId: 'tuna', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'fire_talisman', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'rune_full_helm', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'lava_battlestaff', minQty: 1, maxQty: 1, weight: 2 },
    ],
  },
  {
    typeId: 'imp',
    name: 'Imp',
    examine: 'A mischievous little crimson demon.',
    modelId: 'imp',
    combatLevel: 2,
    maxHp: 8,
    size: 1,
    attack: 1, strength: 1, defence: 1, magic: 1, ranged: 1,
    maxHit: 1, attackSpeed: 4, wanderRadius: 6, respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'red_bead', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'yellow_bead', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'black_bead', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'white_bead', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'coins', minQty: 2, maxQty: 12, weight: 20 },
      { itemId: 'fire_rune', minQty: 2, maxQty: 6, weight: 10 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 6 },
    ],
  },
  {
    typeId: 'highwayman',
    name: 'Highwayman',
    examine: 'Stand and deliver! A masked road bandit.',
    modelId: 'highwayman',
    combatLevel: 5,
    maxHp: 13,
    size: 1,
    attack: 4, strength: 4, defence: 4, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 35,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'bones', minQty: 1, maxQty: 1 },
      { itemId: 'black_cape', minQty: 1, maxQty: 1 },
    ],
    rareDrops: [
      { itemId: 'coins', minQty: 5, maxQty: 24, weight: 70 },
      { itemId: 'iron_dagger', minQty: 1, maxQty: 1, weight: 30 },
    ],
  },
  {
    typeId: 'dwarf',
    name: 'Dwarf',
    examine: 'A sturdy bearded miner of the Dwarven Mines.',
    modelId: 'dwarf',
    combatLevel: 10,
    maxHp: 16,
    size: 1,
    attack: 8, strength: 8, defence: 6, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 6, maxQty: 30, weight: 38 },
      { itemId: 'bronze_pickaxe', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'copper_ore', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'iron_ore', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'coal', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'earth_talisman', minQty: 1, maxQty: 1, weight: 5 },
    ],
  },
  {
    typeId: 'giant_frog',
    name: 'Giant frog',
    examine: 'An enormous slimy swamp amphibian.',
    modelId: 'giant_frog',
    combatLevel: 13,
    maxHp: 23,
    size: 2,
    attack: 10, strength: 10, defence: 9, magic: 1, ranged: 1,
    maxHit: 3, attackSpeed: 5, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 8, maxQty: 36, weight: 65 },
      { itemId: 'water_rune', minQty: 4, maxQty: 12, weight: 35 },
    ],
  },
  {
    typeId: 'zombie',
    name: 'Zombie',
    examine: 'A shambling, decaying corpse.',
    modelId: 'zombie',
    combatLevel: 13,
    maxHp: 22,
    size: 1,
    attack: 10, strength: 11, defence: 9, magic: 1, ranged: 1,
    maxHit: 3, attackSpeed: 5, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 40,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 6, maxQty: 32, weight: 46 },
      { itemId: 'iron_dagger', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'chaos_rune', minQty: 2, maxQty: 5, weight: 18 },
      { itemId: 'nature_rune', minQty: 1, maxQty: 3, weight: 18 },
    ],
  },
  {
    typeId: 'elvarg_dragon',
    name: 'Elvarg',
    examine: 'The fearsome emerald dragon! Bring an Anti-dragon shield!',
    modelId: 'elvarg_dragon',
    combatLevel: 83,
    maxHp: 80,
    size: 2,
    attack: 70, strength: 72, defence: 70, magic: 65, ranged: 1,
    maxHit: 11, attackSpeed: 4, aggressive: true, aggroRadius: 6, wanderRadius: 4, respawnTicks: 75,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'dragon_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 350, maxQty: 1200, weight: 32 },
      { itemId: 'lobster', minQty: 1, maxQty: 2, weight: 18 },
      { itemId: 'rune_full_helm', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'rune_platelegs', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'rune_scimitar', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'death_rune', minQty: 8, maxQty: 18, weight: 16 },
    ],
  },
  {
    typeId: 'obor',
    name: 'Obor',
    examine: 'The towering Hill Giant King of Edgeville Dungeon!',
    modelId: 'obor',
    combatLevel: 106,
    maxHp: 120,
    size: 2,
    attack: 88, strength: 92, defence: 78, magic: 1, ranged: 60,
    maxHit: 16, attackSpeed: 6, aggressive: true, aggroRadius: 6, wanderRadius: 4, respawnTicks: 80,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'hill_giant_club', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'rune_platelegs', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'rune_full_helm', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'rune_kiteshield', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'coins', minQty: 1200, maxQty: 3500, weight: 30 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'law_rune', minQty: 15, maxQty: 40, weight: 14 },
    ],
  },
  {
    typeId: 'bryophyta',
    name: 'Bryophyta',
    examine: 'Ancient overgrown Moss Giant matriarch of Varrock Sewers!',
    modelId: 'bryophyta',
    combatLevel: 128,
    maxHp: 115,
    size: 2,
    attack: 82, strength: 84, defence: 90, magic: 85, ranged: 1,
    maxHit: 15, attackSpeed: 5, aggressive: true, aggroRadius: 6, wanderRadius: 4, respawnTicks: 80,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'bryophytas_essence', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'bryophytas_staff', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'nature_rune', minQty: 30, maxQty: 80, weight: 26 },
      { itemId: 'rune_platelegs', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'coins', minQty: 1500, maxQty: 4200, weight: 32 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 16 },
    ],
  },
  {
    typeId: 'delrith',
    name: 'Delrith',
    examine: 'A terrible ancient demon summoned at the Varrock Stone Circle! Bring Silverlight!',
    modelId: 'delrith',
    combatLevel: 27,
    maxHp: 20,
    size: 2,
    attack: 22, strength: 22, defence: 18, magic: 1, ranged: 1,
    maxHit: 4, attackSpeed: 5, aggressive: true, aggroRadius: 5, wanderRadius: 3, respawnTicks: 60,
    questBossId: 'demon_slayer',
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
  },
  {
    typeId: 'ice_giant',
    name: 'Ice giant',
    examine: 'A frost-encrusted giant from the frozen north.',
    modelId: 'ice_giant',
    combatLevel: 53,
    maxHp: 70,
    size: 2,
    attack: 40, strength: 40, defence: 40, magic: 1, ranged: 1,
    maxHit: 7, attackSpeed: 5, aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 50,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 60, maxQty: 260, weight: 32 },
      { itemId: 'mithril_sq_shield', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'mithril_mace', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'water_rune', minQty: 18, maxQty: 40, weight: 16 },
      { itemId: 'law_rune', minQty: 3, maxQty: 7, weight: 12 },
      { itemId: 'death_rune', minQty: 3, maxQty: 6, weight: 10 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 8 },
    ],
  },
  {
    typeId: 'black_knight',
    name: 'Black Knight',
    examine: 'A sinister knight serving the Kinshra.',
    modelId: 'black_knight',
    combatLevel: 33,
    maxHp: 42,
    size: 1,
    attack: 25, strength: 25, defence: 25, magic: 1, ranged: 1,
    stabDef: 24, slashDef: 28, crushDef: 24, rangedDef: 24,
    maxHit: 5, attackSpeed: 4, aggressive: true, aggroRadius: 5, wanderRadius: 4, respawnTicks: 45,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 20, maxQty: 80, weight: 38 },
      { itemId: 'steel_bar', minQty: 1, maxQty: 2, weight: 18 },
      { itemId: 'steel_mace', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'black_mace', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_med_helm', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_sq_shield', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'black_2h_sword', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'black_full_helm_t', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'chaos_rune', minQty: 4, maxQty: 10, weight: 16 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 10 },
    ],
  },
  {
    typeId: 'pirate',
    name: 'Pirate',
    examine: 'A rowdy cutlass-wielding sea dog.',
    modelId: 'pirate',
    combatLevel: 26,
    maxHp: 25,
    size: 1,
    attack: 21, strength: 21, defence: 18, magic: 1, ranged: 1,
    maxHit: 4, attackSpeed: 4, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 40,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 15, maxQty: 65, weight: 46 },
      { itemId: 'iron_scimitar', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'karamjan_rum', minQty: 1, maxQty: 1, weight: 16 },
      { itemId: 'chaos_rune', minQty: 2, maxQty: 6, weight: 12 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 10 },
    ],
  },
  {
    typeId: 'chaos_druid',
    name: 'Chaos druid',
    examine: 'A corrupted druid chanting dark rituals.',
    modelId: 'chaos_druid',
    combatLevel: 13,
    maxHp: 20,
    size: 1,
    attack: 8, strength: 8, defence: 12, magic: 14, ranged: 1,
    maxHit: 2, attackSpeed: 4, wanderRadius: 4, respawnTicks: 35,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'coins', minQty: 10, maxQty: 35, weight: 32 },
      { itemId: 'law_rune', minQty: 2, maxQty: 5, weight: 22 },
      { itemId: 'nature_rune', minQty: 3, maxQty: 6, weight: 22 },
      { itemId: 'air_rune', minQty: 10, maxQty: 24, weight: 14 },
      { itemId: 'black_axe', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'black_mace', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'body_talisman', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 10 },
    ],
  },
  {
    typeId: 'red_dragon',
    name: 'Red dragon',
    examine: 'A massive crimson Wilderness dragon guarding Red Dragon Isle!',
    modelId: 'red_dragon',
    combatLevel: 152,
    maxHp: 140,
    size: 2,
    attack: 120, strength: 124, defence: 120, magic: 90, ranged: 1,
    maxHit: 16, attackSpeed: 4, aggressive: true, aggroRadius: 6, wanderRadius: 4, respawnTicks: 75,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'dragon_bones', minQty: 1, maxQty: 1 },
      { itemId: 'red_dragonhide', minQty: 1, maxQty: 1 },
    ],
    rareDrops: [
      { itemId: 'coins', minQty: 500, maxQty: 2200, weight: 30 },
      { itemId: 'rune_longsword', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'rune_kiteshield', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'red_dhide_body', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'death_rune', minQty: 12, maxQty: 25, weight: 18 },
      { itemId: 'fire_talisman', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'lobster', minQty: 1, maxQty: 3, weight: 18 },
    ],
  },
  {
    typeId: 'minotaur',
    name: 'Minotaur',
    examine: 'A fierce guardian of the Stronghold of Security.',
    modelId: 'minotaur',
    combatLevel: 12,
    maxHp: 16,
    size: 1,
    attack: 10, strength: 10, defence: 10, magic: 1, ranged: 1,
    maxHit: 2, attackSpeed: 4, aggressive: true, aggroRadius: 4, wanderRadius: 4, respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'iron_arrow', minQty: 8, maxQty: 16, weight: 34 },
      { itemId: 'copper_ore', minQty: 1, maxQty: 2, weight: 16 },
      { itemId: 'tin_ore', minQty: 1, maxQty: 2, weight: 16 },
      { itemId: 'coins', minQty: 8, maxQty: 30, weight: 24 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 10 },
    ],
  },

  // === 2. TUTORIAL ISLAND INSTRUCTORS ===
  { typeId: 'gielinor_guide', name: 'Gielinor Guide', examine: 'Your friendly guide to Gielinor.', modelId: 'guide', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'gielinor_guide' },
  { typeId: 'survival_expert', name: 'Survival Expert', examine: 'Teaches woodcutting, firemaking, fishing and cooking.', modelId: 'guide', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'survival_expert' },
  { typeId: 'master_chef', name: 'Master Chef', examine: 'A master of baking bread.', modelId: 'cook', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'master_chef' },
  { typeId: 'quest_guide', name: 'Quest Guide', examine: "Introduces adventurers to Gielinor's quests.", modelId: 'guide', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'quest_guide' },
  { typeId: 'mining_instructor', name: 'Mining Instructor', examine: 'Teaches prospecting, mining, smelting and smithing.', modelId: 'dwarf', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'mining_instructor' },
  { typeId: 'combat_instructor', name: 'Combat Instructor', examine: 'A battle-hardened swordmaster named Vannaka.', modelId: 'vannaka', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'combat_instructor' },
  { typeId: 'account_guide', name: 'Account Guide', examine: 'Explains banking and account security.', modelId: 'banker', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Examine'], dialogueId: 'account_guide' },
  { typeId: 'brother_brace', name: 'Brother Brace', examine: 'A devout Saradominist monk.', modelId: 'monk', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'brother_brace' },
  { typeId: 'magic_instructor', name: 'Magic Instructor', examine: 'A wise wizard ready to send you to Lumbridge.', modelId: 'wizard_blue', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'magic_instructor' },

  // === 3. BANKERS, GE CLERKS, SAILORS, MONKS, SHOPKEEPERS & QUEST NPCS ===
  { typeId: 'banker', name: 'Banker', examine: 'They can look after your items safely.', modelId: 'banker', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, isBanker: true, actions: ['Bank', 'Talk-to', 'Examine'], dialogueId: 'banker' },
  { typeId: 'ge_clerk', name: 'Grand Exchange Clerk', examine: 'Buy and sell items with adventurers across Gielinor!', modelId: 'ge_clerk', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, isGeClerk: true, actions: ['Exchange', 'Talk-to', 'Examine'], dialogueId: 'ge_clerk' },
  { typeId: 'seaman_lorris', name: 'Seaman Lorris', examine: 'Sails to Karamja Island for 30 coins!', modelId: 'sailor', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, isShipCharter: true, actions: ['Pay-fare', 'Talk-to', 'Examine'], dialogueId: 'seaman_lorris' },
  { typeId: 'customs_officer', name: 'Customs officer', examine: 'Sails passengers safely back to Port Sarim.', modelId: 'sailor', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, isShipCharter: true, actions: ['Pay-fare', 'Talk-to', 'Examine'], dialogueId: 'customs_officer' },
  { typeId: 'monk', name: 'Monk', examine: 'A peaceful Saradominist monk of Edgeville Monastery.', modelId: 'monk', combatLevel: 5, maxHp: 15, size: 1, attack: 4, strength: 4, defence: 4, maxHit: 1, attackSpeed: 4, wanderRadius: 3, respawnTicks: 40, actions: ['Talk-to', 'Attack', 'Examine'], dialogueId: 'monk', guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }] },
  { typeId: 'lumbridge_cook', name: 'Cook', examine: "He looks terribly worried about the Duke's cake.", modelId: 'cook', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'lumbridge_cook' },
  { typeId: 'duke_horacio', name: 'Duke Horacio', examine: 'The noble ruler of Lumbridge.', modelId: 'duke', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'duke_horacio' },
  { typeId: 'father_aereck', name: 'Father Aereck', examine: 'The priest of Lumbridge Church.', modelId: 'monk', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'father_aereck' },
  { typeId: 'father_urhney', name: 'Father Urhney', examine: 'A grumpy hermit monk living in the swamp.', modelId: 'monk', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'father_urhney' },
  { typeId: 'restless_ghost', name: 'Restless ghost', examine: 'A translucent spirit searching for his skull.', modelId: 'restless_ghost', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Examine'], dialogueId: 'restless_ghost' },
  { typeId: 'fred_the_farmer', name: 'Fred the Farmer', examine: 'Needs help shearing his sheep.', modelId: 'farmer', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'fred_the_farmer' },
  { typeId: 'general_wartface', name: 'General Wartface', examine: 'Leader of the Goblin Village.', modelId: 'goblin_general', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Examine'], dialogueId: 'goblin_generals' },
  { typeId: 'general_bentnoze', name: 'General Bentnoze', examine: 'Co-leader of the Goblin Village.', modelId: 'goblin_general', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Examine'], dialogueId: 'goblin_generals' },
  { typeId: 'archmage_sedridor', name: 'Archmage Sedridor', examine: "Head wizard of the Wizards' Tower.", modelId: 'archmage', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'archmage_sedridor' },
  { typeId: 'morgan', name: 'Morgan', examine: 'Desperate for someone to slay Count Draynor.', modelId: 'man', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'morgan' },
  { typeId: 'dr_harlow', name: 'Dr Harlow', examine: 'A retired vampyre slayer fond of Varrock ale.', modelId: 'man', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'dr_harlow' },
  { typeId: 'wise_old_man', name: 'Wise Old Man', examine: 'A legendary retired adventurer in Draynor.', modelId: 'wise_old_man', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'wise_old_man' },
  { typeId: 'border_guard', name: 'Border Guard', examine: 'Guards the 10gp toll gate into Al Kharid.', modelId: 'guard', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Examine'], dialogueId: 'border_guard' },
  { typeId: 'ellis_tanner', name: 'Ellis', examine: 'Tans cowhides into soft and hard leather.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, isTanner: true, actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'ellis_tanner' },

  // Shopkeepers
  { typeId: 'shop_lumbridge_general', name: 'Shop keeper', examine: 'Runs the Lumbridge General Store.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'lumbridge_general', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_bob', name: 'Bob', examine: "Owner of Bob's Brilliant Axes.", modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'bobs_axes', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_zeke', name: 'Zeke', examine: 'Sells the finest scimitars in Al Kharid.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'zekes_scimitars', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_silk_trader', name: 'Silk trader', examine: 'Buys and sells fine silk.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, shopId: 'al_kharid_silk', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_gem_trader', name: 'Gem trader', examine: 'Deals in precious gems and jewellery.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, shopId: 'al_kharid_gems', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_aggie', name: 'Aggie', examine: "Draynor Village's resident witch and dye maker.", modelId: 'witch', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'aggie_dyes', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'aggie' },
  { typeId: 'shop_zaff', name: 'Zaff', examine: "Proprietor of Zaff's Superior Staves.", modelId: 'wizard_blue', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'zaff_staves', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_lowe', name: 'Lowe', examine: "Master bowyer at Lowe's Archery Emporium.", modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'lowe_archery', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_varrock_swords', name: 'Swordshop keeper', examine: 'Forges and sells Varrock blades.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'varrock_swords', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_horvik', name: 'Horvik', examine: "Varrock's renowned armourer.", modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'horvik_armour', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_varrock_general', name: 'Shop keeper', examine: 'Runs Varrock General Store.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'varrock_general', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_aubury', name: 'Aubury', examine: "Owner of Aubury's Rune Shop and runecraft scholar.", modelId: 'wizard_blue', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'aubury_runes', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'aubury' },
  { typeId: 'shop_bartender', name: 'Bartender', examine: 'Serves cold ale for 2gp.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, shopId: 'blue_moon_inn', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'death_reaper', name: 'Death', examine: 'The Grim Reaper himself, keeper of lost souls and misplaced belongings.', modelId: 'death_reaper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 0, actions: ['Talk-to', 'Reclaim', 'Examine'], dialogueId: 'death_reaper' },
  { typeId: 'shop_falador_armour', name: 'Cassie', examine: 'Owner of Cassie\'s Shield & Armour Shop in Falador.', modelId: 'woman', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'falador_armour', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_port_sarim_fishing', name: 'Gerrant', examine: "Owner of Gerrant's Fishy Business in Port Sarim.", modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'port_sarim_fishing', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_rimmington_general', name: 'Shop keeper', examine: 'Runs the Rimmington General Store.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'rimmington_general', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  // Stage 4 Quest NPCs & Additional Classic F2P Shopkeepers
  { typeId: 'romeo', name: 'Romeo', examine: 'Hopelessly in love with Juliet in Varrock.', modelId: 'man', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 2, actions: ['Talk-to', 'Examine'], dialogueId: 'romeo' },
  { typeId: 'juliet', name: 'Juliet', examine: 'Gazing out from her Varrock balcony.', modelId: 'woman', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'juliet' },
  { typeId: 'father_lawrence', name: 'Father Lawrence', examine: 'Priest of Varrock Church.', modelId: 'monk', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'father_lawrence' },
  { typeId: 'sir_prysin', name: 'Sir Prysin', examine: 'Guardian of the legendary blade Silverlight.', modelId: 'white_knight', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'sir_prysin' },
  { typeId: 'captain_rovin', name: 'Captain Rovin', examine: 'Captain of the Varrock Palace Guard.', modelId: 'guard', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'captain_rovin' },
  { typeId: 'wizard_traiborn', name: 'Wizard Traiborn', examine: 'Eccentric mage obsessed with the Thingummywut.', modelId: 'wizard_blue', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'wizard_traiborn' },
  { typeId: 'guildmaster', name: 'Guildmaster', examine: "Master of the Champions' Guild and Dragon Slayer quest.", modelId: 'duke', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'champions_guild', actions: ['Talk-to', 'Trade', 'Examine'], dialogueId: 'guildmaster' },
  { typeId: 'oziach', name: 'Oziach', examine: 'Master rune armourer living west of Edgeville.', modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'oziach_armour', actions: ['Talk-to', 'Trade', 'Examine'], dialogueId: 'oziach' },
  { typeId: 'wizard_mizgog', name: 'Wizard Mizgog', examine: 'Missing his four magical beads atop Wizards\' Tower.', modelId: 'archmage', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'wizard_mizgog' },
  { typeId: 'doric', name: 'Doric', examine: 'Friendly dwarven smith living north of Falador.', modelId: 'dwarf', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'doric' },
  { typeId: 'veronica', name: 'Veronica', examine: 'Worried sick about her fiance Ernest inside Draynor Manor.', modelId: 'woman', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'veronica' },
  { typeId: 'professor_oddenstein', name: 'Professor Oddenstein', examine: 'Mad scientist atop Draynor Manor.', modelId: 'guide', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'professor_oddenstein' },
  { typeId: 'wormbrain', name: 'Wormbrain', examine: 'Imprisoned goblin holding a torn Crandor map fragment.', modelId: 'goblin', combatLevel: 2, maxHp: 5, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Attack', 'Examine'], dialogueId: 'wormbrain' },
  { typeId: 'oracle', name: 'Oracle', examine: 'Speaks cryptic prophecies atop snowy Ice Mountain.', modelId: 'woman', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, actions: ['Talk-to', 'Examine'], dialogueId: 'oracle' },
  { typeId: 'captain_ned', name: 'Ned', examine: 'Old sea captain ready to sail to Crandor Island!', modelId: 'sailor', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, isShipCharter: true, actions: ['Talk-to', 'Pay-fare', 'Examine'], dialogueId: 'captain_ned' },
  { typeId: 'shop_thessalia', name: 'Thessalia', examine: "Proprietor of Thessalia's Fine Clothes in Varrock Square.", modelId: 'woman', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'thessalia_clothes', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_apothecary', name: 'Apothecary', examine: 'Brews potions and Cadava mixtures in Varrock.', modelId: 'druid', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'apothecary_potions', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'apothecary' },
  { typeId: 'shop_betty', name: 'Betty', examine: "Owner of Betty's Magic Emporium in Port Sarim.", modelId: 'witch', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'betty_magic', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_brian', name: 'Brian', examine: "Runs Brian's Battleaxe Bazaar in Port Sarim.", modelId: 'shopkeeper', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'brian_battleaxes', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'shop_shantay', name: 'Shantay', examine: 'Runs the desert outpost at Shantay Pass.', modelId: 'al_kharid_warrior', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 1, shopId: 'shantay_pass_shop', actions: ['Trade', 'Talk-to', 'Examine'], dialogueId: 'shopkeeper' },
  { typeId: 'hans', name: 'Hans', examine: "Servant of the Duke of Lumbridge. Ask about your adventure or claim an Explorer's ring 1!", modelId: 'man', combatLevel: 0, maxHp: 10, size: 1, wanderRadius: 2, actions: ['Talk-to', 'Age', 'Examine'], dialogueId: 'hans' },
];

// Strip zero-weight placeholder drops cleanly
for (const a of RAW_ARCHETYPES) {
  if (a.rareDrops) a.rareDrops = a.rareDrops.filter((d) => d.weight > 0);
}

const MUTABLE_ARCHETYPES: NpcArchetype[] = RAW_ARCHETYPES.map((raw, idx) => ({
  ...raw,
  typeIndex: idx,
  attack: raw.attack ?? 1,
  strength: raw.strength ?? 1,
  defence: raw.defence ?? 1,
  magic: raw.magic ?? 1,
  ranged: raw.ranged ?? 1,
  stabDef: raw.stabDef ?? 0,
  slashDef: raw.slashDef ?? 0,
  crushDef: raw.crushDef ?? 0,
  magicDef: raw.magicDef ?? 0,
  rangedDef: raw.rangedDef ?? 0,
  maxHit: raw.maxHit ?? 1,
  attackSpeed: raw.attackSpeed ?? 4,
  attackStyle: raw.attackStyle ?? 'melee',
  attackRange: raw.attackRange ?? 1,
  aggressive: raw.aggressive ?? false,
  aggroRadius: raw.aggroRadius ?? 0,
  wanderRadius: raw.wanderRadius ?? 3,
  respawnTicks: raw.respawnTicks ?? 35,
}));

export const NPC_BY_TYPE: Record<string, NpcArchetype> = Object.fromEntries(
  MUTABLE_ARCHETYPES.map((a) => [a.typeId, a])
);
// Legacy alias for unspawned Champions' Guild duplicate (frees 1 Uint8 wire slot for Death / death_reaper!)
if (NPC_BY_TYPE.guildmaster) {
  NPC_BY_TYPE.shop_champions_guild = NPC_BY_TYPE.guildmaster;
}

// Merge all +124 F2P expansion NPCs + +21 Wave 4 bonus NPCs + +6 Wave 6 endgame NPCs (256 total, exact Uint8 0..255 cap!)
registerF2pNpcExpansion(NPC_BY_TYPE, MUTABLE_ARCHETYPES);
registerBonusNpcExpansion(NPC_BY_TYPE, MUTABLE_ARCHETYPES);
registerWave6NpcExpansion(NPC_BY_TYPE, MUTABLE_ARCHETYPES);

if (MUTABLE_ARCHETYPES.length > 256) {
  throw new Error(
    `[NPC_ARCHETYPES] Uint8 binary wire overflow: ${MUTABLE_ARCHETYPES.length} archetypes exceeds hard 256 limit (typeIndex 0..255)!`
  );
}

// Repack dense sequential 0..N-1 typeIndex so EVERY archetype (0..255) fits cleanly inside the 1-byte Uint8 binary wire field!
for (let i = 0; i < MUTABLE_ARCHETYPES.length; i++) {
  MUTABLE_ARCHETYPES[i].typeIndex = i;
}

export const NPC_ARCHETYPES: readonly NpcArchetype[] = MUTABLE_ARCHETYPES;

export const NPC_BY_TYPE_INDEX: Map<number, NpcArchetype> = new Map(
  NPC_ARCHETYPES.map((a) => [a.typeIndex, a])
);

export function getNpcArchetype(typeId: string): NpcArchetype | undefined {
  return NPC_BY_TYPE[typeId];
}

export function getNpcArchetypeByIndex(index: number): NpcArchetype | undefined {
  return NPC_BY_TYPE_INDEX.get(index);
}

// === MULTI-PLANE 1024x1024 HAND-AUTHORED WORLD NPC SPAWN TABLE (Aggregated from all 11 shared/regions/*.ts!) ===
export interface NpcSpawnDef {
  id: number;
  typeId: string;
  x: number;
  z: number;
  plane: Plane;
  facing?: number;
  tutorialTag?: string;
}

export const NPC_SPAWNS: readonly NpcSpawnDef[] = [
  ...ALL_REGION_NPC_SPAWNS,
  { id: ALL_REGION_NPC_SPAWNS.length + 1, typeId: 'hans', x: 448, z: 822, plane: 0, facing: 128 },
];
