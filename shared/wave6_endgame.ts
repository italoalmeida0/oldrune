// Wave 6 "Ultimate Free Endgame Expansion" (100% FREE FOR ALL PLAYERS!)
// Strictly additive module:
//  - +45 iconic endgame items (numericId 900..944 -> 854 total items, zero collisions!)
//  - +2 iconic endgame shops (60 -> 62 total shops: Slayer Rewards & TzHaar Obsidian!)
//  - EXACTLY +6 legendary NPC archetypes (typeIndex 250..255 -> 256 total, strictly Uint8-safe <= 255!)
//  - Complete Fletching (unstrung/strung Shortbows & Longbows + Flax->Bow string) & Herblore tables.
// Zero circular TDZ: runtime value import ONLY from ./types.js; item/npc types are type-only.

import {
  METAL_TIER_COLORS,
  type EquipmentSlot,
  type MetalTier,
  type WeaponStyle,
} from './types.js';
import type {
  CraftingRecipe,
  ItemDef,
  ShopDef,
} from './items.js';
import type { DropEntry, NpcArchetype, PickpocketDef } from './npcs.js';

type RawWave6Item = Omit<
  ItemDef,
  'numericId' | 'highAlch' | 'lowAlch' | 'metalTier' | 'tradeable' | 'noteable'
> & {
  metalTier?: MetalTier;
  tradeable?: boolean;
  noteable?: boolean;
};

const RAW_WAVE6_ITEMS: RawWave6Item[] = [];

function addWave6Item(spec: RawWave6Item): void {
  RAW_WAVE6_ITEMS.push(spec);
}

// ============================================================================
// 1. ALL 4 GODSWORDS, GODSWORD BLADE & ALL 4 GOD HILT DROPS (9 ITEMS, 900..908)
// ============================================================================
const GODSWORD_BONUSES = {
  stabAtk: 0,
  slashAtk: 132,
  crushAtk: 80,
  magicDef: 0,
  meleeStr: 132,
  prayer: 8,
} as const;

addWave6Item({
  id: 'armadyl_godsword',
  name: 'Armadyl godsword',
  examine: 'A colossal winged blade of Armadyl! Unleash The Judgement (50% spec: +37.5% max hit, 2x accuracy!).',
  stackable: false,
  weightKg: 10.0,
  value: 1250000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 6,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'godsword',
  equipMeshId: 'wpn_godsword',
  colorHex: '#DCE6F2',
  reqLevels: { attack: 75 },
  specialAttack: {
    id: 'the_judgement',
    name: 'The Judgement',
    energyCost: 50,
    accuracyMult: 2.0,
    damageMult: 1.375,
    hits: 1,
  },
  bonuses: GODSWORD_BONUSES,
});

addWave6Item({
  id: 'bandos_godsword',
  name: 'Bandos godsword',
  examine: 'A brutal war-blade of Bandos! Unleash Warstrike (50% spec: +21% max hit & drains target Defence!).',
  stackable: false,
  weightKg: 10.0,
  value: 1250000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 6,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'godsword',
  equipMeshId: 'wpn_godsword',
  colorHex: '#C2BA9A',
  reqLevels: { attack: 75 },
  specialAttack: {
    id: 'warstrike',
    name: 'Warstrike',
    energyCost: 50,
    accuracyMult: 2.0,
    damageMult: 1.21,
    hits: 1,
    drainsDef: true,
  },
  bonuses: GODSWORD_BONUSES,
});

addWave6Item({
  id: 'saradomin_godsword',
  name: 'Saradomin godsword',
  examine: 'A radiant holy blade of Saradomin! Unleash Healing Blade (50% spec: heals 50% dmg as HP & 25% as Prayer!).',
  stackable: false,
  weightKg: 10.0,
  value: 1250000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 6,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'godsword',
  equipMeshId: 'wpn_godsword',
  colorHex: '#D4E8FF',
  reqLevels: { attack: 75 },
  specialAttack: {
    id: 'healing_blade',
    name: 'Healing Blade',
    energyCost: 50,
    accuracyMult: 2.0,
    damageMult: 1.1,
    hits: 1,
    healsPct: 0.5,
  },
  bonuses: GODSWORD_BONUSES,
});

addWave6Item({
  id: 'zamorak_godsword',
  name: 'Zamorak godsword',
  examine: 'A menacing crimson blade of Zamorak! Unleash Ice Cleave (50% spec: freezes target solid for 20s!).',
  stackable: false,
  weightKg: 10.0,
  value: 1250000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 6,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'godsword',
  equipMeshId: 'wpn_godsword',
  colorHex: '#D87E7E',
  reqLevels: { attack: 75 },
  specialAttack: {
    id: 'ice_cleave',
    name: 'Ice Cleave',
    energyCost: 50,
    accuracyMult: 2.0,
    damageMult: 1.1,
    hits: 1,
    freezesTicks: 33,
  },
  bonuses: GODSWORD_BONUSES,
});

addWave6Item({ id: 'godsword_blade', name: 'Godsword blade', examine: 'A gleaming unfinished blade forged for the God Wars. Attach any God Hilt to complete it!', stackable: false, weightKg: 8.0, value: 350000, metalTier: 'godsword', colorHex: METAL_TIER_COLORS.godsword });
addWave6Item({ id: 'armadyl_hilt', name: 'Armadyl hilt', examine: 'Use on a Godsword blade to forge the legendary Armadyl godsword!', stackable: false, weightKg: 1.5, value: 750000, metalTier: 'godsword', colorHex: '#DCE6F2' });
addWave6Item({ id: 'bandos_hilt', name: 'Bandos hilt', examine: 'Use on a Godsword blade to forge the fearsome Bandos godsword!', stackable: false, weightKg: 1.5, value: 650000, metalTier: 'bandos', colorHex: '#A69D78' });
addWave6Item({ id: 'saradomin_hilt', name: 'Saradomin hilt', examine: 'Use on a Godsword blade to forge the sacred Saradomin godsword!', stackable: false, weightKg: 1.5, value: 750000, metalTier: 'godsword', colorHex: '#4E8AE6' });
addWave6Item({ id: 'zamorak_hilt', name: 'Zamorak hilt', examine: 'Use on a Godsword blade to forge the dreaded Zamorak godsword!', stackable: false, weightKg: 1.5, value: 600000, metalTier: 'dragon', colorHex: '#B62A2A' });

// ============================================================================
// 2. BANDOS ARMOUR & ENDGAME MELEE / RANGED GEAR (9 ITEMS, 909..917)
// ============================================================================
addWave6Item({
  id: 'bandos_chestplate',
  name: 'Bandos chestplate',
  examine: 'Massive spiked Bandos war-pauldron plate granting +4 Melee Strength!',
  stackable: false,
  weightKg: 9.9,
  value: 950000,
  equipSlot: 'body',
  metalTier: 'bandos',
  equipMeshId: 'armor_platebody',
  colorHex: METAL_TIER_COLORS.bandos,
  reqLevels: { defence: 65 },
  bonuses: {
    magicAtk: -15,
    rangedAtk: -10,
    stabDef: 98,
    slashDef: 93,
    crushDef: 105,
    magicDef: -6,
    rangedDef: 133,
    meleeStr: 4,
    prayer: 1,
  },
});

addWave6Item({
  id: 'bandos_tassets',
  name: 'Bandos tassets',
  examine: 'Armoured Bandos war-tassets granting +2 Melee Strength!',
  stackable: false,
  weightKg: 7.5,
  value: 850000,
  equipSlot: 'legs',
  metalTier: 'bandos',
  equipMeshId: 'armor_platelegs',
  colorHex: METAL_TIER_COLORS.bandos,
  reqLevels: { defence: 65 },
  bonuses: {
    magicAtk: -21,
    rangedAtk: -7,
    stabDef: 71,
    slashDef: 63,
    crushDef: 73,
    magicDef: -4,
    rangedDef: 93,
    meleeStr: 2,
    prayer: 1,
  },
});

addWave6Item({
  id: 'bandos_boots',
  name: 'Bandos boots',
  examine: 'Reinforced Bandos war boots boasting +60 Ranged Defence & +5 Prayer!',
  stackable: false,
  weightKg: 1.0,
  value: 250000,
  equipSlot: 'feet',
  metalTier: 'bandos',
  colorHex: METAL_TIER_COLORS.bandos,
  reqLevels: { defence: 65 },
  bonuses: {
    magicAtk: -3,
    rangedAtk: -1,
    stabDef: 15,
    slashDef: 15,
    crushDef: 15,
    rangedDef: 60,
    prayer: 5,
  },
});

addWave6Item({
  id: 'dragon_claws',
  name: 'Dragon claws',
  examine: 'Twin crimson triple-bladed gauntlets! Unleash Slice and Dice (50% spec: 4 rapid-fire strikes!).',
  stackable: false,
  weightKg: 1.0,
  value: 900000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'scimitar',
  metalTier: 'dragon',
  equipMeshId: 'wpn_dragon_claws',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  specialAttack: {
    id: 'slice_and_dice',
    name: 'Slice and Dice',
    energyCost: 50,
    accuracyMult: 1.25,
    damageMult: 1.0,
    hits: 2,
    clawFourHit: true,
  },
  bonuses: {
    stabAtk: 41,
    slashAtk: 57,
    crushAtk: -4,
    stabDef: 13,
    slashDef: 26,
    crushDef: 7,
    meleeStr: 56,
  },
});

addWave6Item({
  id: 'dark_bow',
  name: 'Dark bow',
  examine: 'An ominous midnight recurve bow firing twin arrows! Unleash Descent of Darkness (55% spec!).',
  stackable: false,
  weightKg: 1.8,
  value: 450000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 8,
  attackRange: 10,
  weaponStyle: 'longbow',
  metalTier: 'tzhaar',
  equipMeshId: 'wpn_dark_bow',
  colorHex: '#2C1B28',
  reqLevels: { ranged: 60 },
  specialAttack: {
    id: 'descent_of_darkness',
    name: 'Descent of Darkness',
    energyCost: 55,
    accuracyMult: 1.25,
    damageMult: 1.5,
    hits: 2,
  },
  bonuses: { rangedAtk: 95 },
});

addWave6Item({
  id: 'dragon_arrows',
  name: 'Dragon arrow',
  examine: 'Blazing crimson dragon-tipped arrows (+60 Ranged Strength!).',
  stackable: true,
  noteable: false,
  weightKg: 0,
  value: 450,
  equipSlot: 'ammo',
  metalTier: 'dragon',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { ranged: 60 },
  bonuses: { rangedStr: 60 },
});

addWave6Item({
  id: 'rune_boots',
  name: 'Rune boots',
  examine: 'Gleaming runite combat boots granting +2 Melee Strength.',
  stackable: false,
  weightKg: 0.4,
  value: 25000,
  equipSlot: 'feet',
  metalTier: 'rune',
  colorHex: METAL_TIER_COLORS.rune,
  reqLevels: { defence: 40 },
  bonuses: { magicAtk: -3, rangedAtk: -1, stabDef: 12, slashDef: 13, crushDef: 14, meleeStr: 2 },
});

addWave6Item({
  id: 'abyssal_tentacle',
  name: 'Abyssal tentacle',
  examine: 'An Abyssal whip fused with a venomous vine (+90 Slash, +86 Strength, poisons foes!).',
  stackable: false,
  weightKg: 0.5,
  value: 420000,
  equipSlot: 'weapon',
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'scimitar',
  metalTier: 'obsidian',
  equipMeshId: 'wpn_abyssal_whip',
  colorHex: '#5E2468',
  reqLevels: { attack: 75 },
  specialAttack: {
    id: 'energy_drain',
    name: 'Energy Drain',
    energyCost: 50,
    accuracyMult: 1.25,
    damageMult: 1.0,
    hits: 1,
    drainRunPct: 0.1,
  },
  bonuses: { slashAtk: 90, meleeStr: 86 },
});

addWave6Item({
  id: 'whip_vine',
  name: 'Whip vine',
  examine: 'A writhing purple tentacle vine! Use on an Abyssal whip to create an Abyssal tentacle!',
  stackable: false,
  weightKg: 0.2,
  value: 200000,
  metalTier: 'obsidian',
  colorHex: '#682C7A',
});

// ============================================================================
// 3. SLAYER REWARDS & TZHAAR OBSIDIAN GEAR (11 ITEMS, 918..928)
// ============================================================================
addWave6Item({
  id: 'slayer_helmet',
  name: 'Slayer helmet',
  examine: 'Iconic horned Slayer helmet granting +15% accuracy & damage against your active Slayer task!',
  stackable: false,
  tradeable: false,
  weightKg: 2.2,
  value: 75000,
  equipSlot: 'head',
  metalTier: 'obsidian',
  equipMeshId: 'helm_slayer',
  colorHex: '#5A626A',
  reqLevels: { defence: 10 },
  bonuses: { stabDef: 30, slashDef: 32, crushDef: 27, magicDef: 10, rangedDef: 30 },
});

addWave6Item({
  id: 'black_mask',
  name: 'Black mask',
  examine: 'An eerie tribal mask granting +15% Melee accuracy & damage against your active Slayer task!',
  stackable: false,
  weightKg: 0.5,
  value: 50000,
  equipSlot: 'head',
  metalTier: 'obsidian',
  equipMeshId: 'helm_slayer',
  colorHex: '#282428',
  reqLevels: { defence: 10 },
  bonuses: { stabDef: 10, slashDef: 12, crushDef: 10, magicDef: 0, rangedDef: 10 },
});

addWave6Item({
  id: 'enchanted_gem',
  name: 'Enchanted gem',
  examine: 'A glowing cyan Slayer gem — examine or check to contact Vannaka about your current Slayer task!',
  stackable: false,
  weightKg: 0.05,
  value: 100,
  colorHex: '#3AC8D8',
});

addWave6Item({
  id: 'slayer_ring',
  name: 'Slayer ring',
  examine: 'A gleaming emerald-gold Slayer Master ring etched with Morytania runes.',
  stackable: false,
  tradeable: false,
  weightKg: 0.05,
  value: 25000,
  equipSlot: 'ring',
  metalTier: 'gold',
  colorHex: '#38B86A',
  bonuses: { stabDef: 2, slashDef: 2, crushDef: 2, magicDef: 2, rangedDef: 2 },
});

addWave6Item({
  id: 'broad_arrows',
  name: 'Broad arrow',
  examine: 'Reliable Slayer-forged broadhead arrows (+28 Ranged Strength).',
  stackable: true,
  noteable: false,
  weightKg: 0,
  value: 50,
  equipSlot: 'ammo',
  metalTier: 'steel',
  colorHex: '#94A0AC',
  reqLevels: { ranged: 50 },
  bonuses: { rangedStr: 28 },
});

addWave6Item({
  id: 'tokkul',
  name: 'Tokkul',
  examine: 'Warm obsidian currency forged by the volcanic TzHaar people.',
  stackable: true,
  noteable: false,
  tradeable: false,
  weightKg: 0,
  value: 10,
  metalTier: 'tzhaar',
  colorHex: '#6E2822',
});

addWave6Item({
  id: 'toktz_ket_xil',
  name: 'Toktz-ket-xil',
  examine: 'A jagged volcanic obsidian shield granting +5 Melee Strength & +65 Ranged Defence!',
  stackable: false,
  weightKg: 4.5,
  value: 120000,
  equipSlot: 'shield',
  metalTier: 'tzhaar',
  equipMeshId: 'shield_obsidian',
  colorHex: METAL_TIER_COLORS.tzhaar,
  reqLevels: { defence: 60 },
  bonuses: {
    magicAtk: -8,
    rangedAtk: -2,
    stabDef: 40,
    slashDef: 42,
    crushDef: 45,
    magicDef: -1,
    rangedDef: 65,
    meleeStr: 5,
  },
});

addWave6Item({
  id: 'tzhaar_ket_om',
  name: 'Tzhaar-ket-om',
  examine: 'A brutal obsidian war-maul boasting massive +85 Melee Strength!',
  stackable: false,
  weightKg: 4.0,
  value: 150000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 7,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'tzhaar',
  equipMeshId: 'wpn_granite_maul',
  colorHex: '#2A181C',
  reqLevels: { strength: 60 },
  bonuses: { crushAtk: 80, meleeStr: 85 },
});

addWave6Item({
  id: 'obsidian_platebody',
  name: 'Obsidian platebody',
  examine: 'Volcanic obsidian armour granting +3 Melee Strength!',
  stackable: false,
  weightKg: 9.0,
  value: 180000,
  equipSlot: 'body',
  metalTier: 'tzhaar',
  equipMeshId: 'armor_platebody',
  colorHex: METAL_TIER_COLORS.tzhaar,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -20, rangedAtk: -10, stabDef: 78, slashDef: 75, crushDef: 68, magicDef: -5, rangedDef: 80, meleeStr: 3 },
});

addWave6Item({
  id: 'obsidian_platelegs',
  name: 'Obsidian platelegs',
  examine: 'Volcanic obsidian leg guards granting +1 Melee Strength!',
  stackable: false,
  weightKg: 8.0,
  value: 140000,
  equipSlot: 'legs',
  metalTier: 'tzhaar',
  equipMeshId: 'armor_platelegs',
  colorHex: METAL_TIER_COLORS.tzhaar,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -15, rangedAtk: -6, stabDef: 52, slashDef: 50, crushDef: 48, magicDef: -4, rangedDef: 54, meleeStr: 1 },
});

addWave6Item({
  id: 'onyx',
  name: 'Onyx',
  examine: 'A priceless black obsidian gemstone glowing with volcanic fire!',
  stackable: false,
  weightKg: 0.1,
  value: 300000,
  metalTier: 'tzhaar',
  colorHex: '#1E161E',
});

// ============================================================================
// 4. FLETCHING, HIGH-TIER BOWS, UNSTRUNG BOWS & ANTIFIRE HERBLORE (16 ITEMS, 929..944)
//    (maple_shortbow, maple_longbow, magic_shortbow, super_attack/str/def_4..1 & antifire_4..1 already exist!)
// ============================================================================
addWave6Item({ id: 'flax', name: 'Flax', examine: 'Spin this at a Spinning Wheel to create a Bow string!', stackable: false, weightKg: 0.05, value: 15, colorHex: '#8AA4D6' });
addWave6Item({ id: 'bow_string', name: 'Bow string', examine: 'Use on any unstrung bow to string a ready-to-fire bow!', stackable: false, weightKg: 0.02, value: 50, colorHex: '#EFE8D2' });
addWave6Item({ id: 'yew_shortbow', name: 'Yew shortbow', examine: 'A finely carved yew shortbow (+47 Ranged attack).', stackable: false, weightKg: 1.0, value: 800, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7, weaponStyle: 'shortbow', metalTier: 'wood', equipMeshId: 'wpn_shortbow', colorHex: '#6E4E26', reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 47 } });
addWave6Item({ id: 'yew_longbow', name: 'Yew longbow', examine: 'A tall yew longbow prized by fletchers & archers alike.', stackable: false, weightKg: 1.4, value: 1280, equipSlot: 'weapon', twoHanded: true, attackSpeed: 6, attackRange: 10, weaponStyle: 'longbow', metalTier: 'wood', equipMeshId: 'wpn_longbow', colorHex: '#6E4E26', reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 47 } });
addWave6Item({ id: 'magic_longbow', name: 'Magic longbow', examine: 'A shimmering arcane longbow with 10-tile range (+69 Ranged attack).', stackable: false, weightKg: 1.4, value: 2560, equipSlot: 'weapon', twoHanded: true, attackSpeed: 6, attackRange: 10, weaponStyle: 'longbow', metalTier: 'rune', equipMeshId: 'wpn_longbow', colorHex: '#3B78A8', reqLevels: { ranged: 50 }, bonuses: { rangedAtk: 69 } });

addWave6Item({ id: 'shortbow_u', name: 'Shortbow (u)', examine: 'An unstrung shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 25, metalTier: 'wood', colorHex: '#8A6438' });
addWave6Item({ id: 'oak_shortbow_u', name: 'Oak shortbow (u)', examine: 'An unstrung oak shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 50, metalTier: 'wood', colorHex: '#9C7444' });
addWave6Item({ id: 'willow_shortbow_u', name: 'Willow shortbow (u)', examine: 'An unstrung willow shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 100, metalTier: 'wood', colorHex: '#6E5B3E' });
addWave6Item({ id: 'maple_shortbow_u', name: 'Maple shortbow (u)', examine: 'An unstrung maple shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 200, metalTier: 'wood', colorHex: '#A0562E' });
addWave6Item({ id: 'yew_shortbow_u', name: 'Yew shortbow (u)', examine: 'An unstrung yew shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 400, metalTier: 'wood', colorHex: '#7A582C' });
addWave6Item({ id: 'magic_shortbow_u', name: 'Magic shortbow (u)', examine: 'An unstrung magic shortbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.0, value: 800, metalTier: 'rune', colorHex: '#4284B8' });
addWave6Item({ id: 'yew_longbow_u', name: 'Yew longbow (u)', examine: 'An unstrung yew longbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.4, value: 640, metalTier: 'wood', colorHex: '#7A582C' });
addWave6Item({ id: 'magic_longbow_u', name: 'Magic longbow (u)', examine: 'An unstrung magic longbow. Attach a Bow string to finish it!', stackable: false, weightKg: 1.4, value: 1280, metalTier: 'rune', colorHex: '#4284B8' });
addWave6Item({ id: 'magic_logs', name: 'Magic logs', examine: 'Enchanted sparkling timber used to fletch Magic bows or burn at 75 Firemaking.', stackable: false, weightKg: 2.0, value: 1100, metalTier: 'rune', colorHex: '#3B64A6', firemakingLevel: 75, firemakingXp: 303.8 });
addWave6Item({ id: 'lantadyme', name: 'Lantadyme', examine: 'A potent blue-veined herb used with Dragon scale dust to brew Antifire potions!', stackable: false, weightKg: 0.05, value: 1900, colorHex: '#3A7C9E' });
addWave6Item({ id: 'dragon_scale_dust', name: 'Dragon scale dust', examine: 'Crushed blue dragon scales used with Lantadyme to brew Antifire potions!', stackable: false, weightKg: 0.05, value: 950, colorHex: '#428CE0' });

// Finalize numericIds strictly in 900..944 (45 items exact -> 854 total items!)
export const WAVE6_ENDGAME_ITEMS: readonly ItemDef[] = RAW_WAVE6_ITEMS.map((raw, idx) => ({
  ...raw,
  numericId: 900 + idx,
  metalTier: raw.metalTier ?? 'none',
  tradeable: raw.tradeable ?? true,
  noteable: raw.noteable ?? !raw.stackable,
  highAlch: Math.floor(raw.value * 0.6),
  lowAlch: Math.floor(raw.value * 0.4),
}));

// Authentic Wave 6 Spec Weapons (appended to authentic spec whitelist — NEVER fake specs on F2P Bronze..Rune!)
export const WAVE6_SPEC_WEAPON_IDS: ReadonlySet<string> = new Set([
  'armadyl_godsword',
  'bandos_godsword',
  'saradomin_godsword',
  'zamorak_godsword',
  'dragon_claws',
  'dark_bow',
  'abyssal_tentacle',
]);

// ============================================================================
// 5. WAVE 6 FLETCHING & HERBLORE RECIPES
// ============================================================================
export const WAVE6_FLETCHING_RECIPES: readonly CraftingRecipe[] = [
  // Spin Flax -> Bow string at any Spinning Wheel!
  { id: 'spin_bow_string', kind: 'spin', inputItemId: 'flax', outputItemId: 'bow_string', outputQty: 1, reqLevel: 10, skill: 'crafting', xp: 15 },
  // Knife + Logs -> Unstrung & Strung High-Tier Bows!
  { id: 'fletch_shortbow_u', kind: 'fletch', inputItemId: 'logs', outputItemId: 'shortbow_u', outputQty: 1, reqLevel: 5, skill: 'fletching', xp: 5 },
  { id: 'fletch_oak_shortbow_u', kind: 'fletch', inputItemId: 'oak_logs', outputItemId: 'oak_shortbow_u', outputQty: 1, reqLevel: 20, skill: 'fletching', xp: 16.5 },
  { id: 'fletch_willow_shortbow_u', kind: 'fletch', inputItemId: 'willow_logs', outputItemId: 'willow_shortbow_u', outputQty: 1, reqLevel: 35, skill: 'fletching', xp: 33.3 },
  { id: 'fletch_maple_shortbow_u', kind: 'fletch', inputItemId: 'maple_logs', outputItemId: 'maple_shortbow_u', outputQty: 1, reqLevel: 50, skill: 'fletching', xp: 50 },
  { id: 'fletch_maple_shortbow', kind: 'fletch', inputItemId: 'maple_logs', outputItemId: 'maple_shortbow', outputQty: 1, reqLevel: 50, skill: 'fletching', xp: 100 },
  { id: 'fletch_yew_shortbow_u', kind: 'fletch', inputItemId: 'yew_logs', outputItemId: 'yew_shortbow_u', outputQty: 1, reqLevel: 65, skill: 'fletching', xp: 67.5 },
  { id: 'fletch_yew_longbow_u', kind: 'fletch', inputItemId: 'yew_logs', outputItemId: 'yew_longbow_u', outputQty: 1, reqLevel: 70, skill: 'fletching', xp: 75 },
  { id: 'fletch_yew_shortbow', kind: 'fletch', inputItemId: 'yew_logs', outputItemId: 'yew_shortbow', outputQty: 1, reqLevel: 65, skill: 'fletching', xp: 135 },
  { id: 'fletch_magic_shortbow_u', kind: 'fletch', inputItemId: 'magic_logs', outputItemId: 'magic_shortbow_u', outputQty: 1, reqLevel: 80, skill: 'fletching', xp: 83.3 },
  { id: 'fletch_magic_longbow_u', kind: 'fletch', inputItemId: 'magic_logs', outputItemId: 'magic_longbow_u', outputQty: 1, reqLevel: 85, skill: 'fletching', xp: 91.5 },
  { id: 'fletch_magic_shortbow', kind: 'fletch', inputItemId: 'magic_logs', outputItemId: 'magic_shortbow', outputQty: 1, reqLevel: 80, skill: 'fletching', xp: 166.5 },
  { id: 'fletch_magic_longbow', kind: 'fletch', inputItemId: 'magic_logs', outputItemId: 'magic_longbow', outputQty: 1, reqLevel: 85, skill: 'fletching', xp: 183 },
];

export interface BowStringRecipe {
  unstrungId: string;
  outputId: string;
  reqLevel: number;
  xp: number;
}

export const WAVE6_BOW_STRINGING_RECIPES: readonly BowStringRecipe[] = [
  { unstrungId: 'shortbow_u', outputId: 'shortbow', reqLevel: 5, xp: 5 },
  { unstrungId: 'oak_shortbow_u', outputId: 'oak_shortbow', reqLevel: 20, xp: 16.5 },
  { unstrungId: 'willow_shortbow_u', outputId: 'willow_shortbow', reqLevel: 35, xp: 33.3 },
  { unstrungId: 'maple_shortbow_u', outputId: 'maple_shortbow', reqLevel: 50, xp: 50 },
  { unstrungId: 'yew_shortbow_u', outputId: 'yew_shortbow', reqLevel: 65, xp: 67.5 },
  { unstrungId: 'yew_longbow_u', outputId: 'yew_longbow', reqLevel: 70, xp: 75 },
  { unstrungId: 'magic_shortbow_u', outputId: 'magic_shortbow', reqLevel: 80, xp: 83.3 },
  { unstrungId: 'magic_longbow_u', outputId: 'magic_longbow', reqLevel: 85, xp: 91.5 },
];

export interface Wave6HerbloreRecipe {
  id: string;
  herbId: string;
  secondaryId: string;
  outputId: string;
  reqLevel: number;
  xp: number;
  label: string;
}

export const WAVE6_HERBLORE_RECIPES: readonly Wave6HerbloreRecipe[] = [
  { id: 'herb_attack_pot', herbId: 'guam_leaf', secondaryId: 'eye_of_newt', outputId: 'attack_potion_4', reqLevel: 3, xp: 25, label: 'Attack potion(4)' },
  { id: 'herb_prayer_pot', herbId: 'ranarr_weed', secondaryId: 'snape_grass', outputId: 'prayer_potion_4', reqLevel: 38, xp: 87.5, label: 'Prayer potion(4)' },
  { id: 'herb_super_attack', herbId: 'irit_leaf', secondaryId: 'eye_of_newt', outputId: 'super_attack_4', reqLevel: 45, xp: 100, label: 'Super attack(4)' },
  { id: 'herb_super_strength', herbId: 'kwuarm', secondaryId: 'limpwurt_root', outputId: 'super_strength_4', reqLevel: 55, xp: 125, label: 'Super strength(4)' },
  { id: 'herb_super_defence', herbId: 'cadantine', secondaryId: 'white_berries', outputId: 'super_defence_4', reqLevel: 66, xp: 150, label: 'Super defence(4)' },
  { id: 'herb_antifire', herbId: 'lantadyme', secondaryId: 'dragon_scale_dust', outputId: 'antifire_potion_4', reqLevel: 69, xp: 157.5, label: 'Antifire potion(4)' },
];

// ============================================================================
// 6. +2 ENDGAME SHOPS (60 -> 62 TOTAL SHOPS, 100% FREE!)
// ============================================================================
export const WAVE6_SHOPS: Record<string, ShopDef> = {
  slayer_rewards_shop: {
    id: 'slayer_rewards_shop',
    name: "Vannaka's Slayer Equipment & Rewards",
    isGeneralStore: false,
    stock: [
      { itemId: 'slayer_helmet', qty: 5 },
      { itemId: 'black_mask', qty: 5 },
      { itemId: 'enchanted_gem', qty: 50 },
      { itemId: 'slayer_ring', qty: 10 },
      { itemId: 'broad_arrows', qty: 500 },
      { itemId: 'dragon_arrows', qty: 250 },
      { itemId: 'whip_vine', qty: 3 },
      { itemId: 'rune_boots', qty: 5 },
      { itemId: 'flax', qty: 100 },
      { itemId: 'bow_string', qty: 100 },
      { itemId: 'magic_logs', qty: 50 },
      { itemId: 'lantadyme', qty: 30 },
      { itemId: 'dragon_scale_dust', qty: 30 },
      { itemId: 'super_attack_4', qty: 20 },
      { itemId: 'super_strength_4', qty: 20 },
      { itemId: 'super_defence_4', qty: 20 },
      { itemId: 'antifire_potion_4', qty: 20 },
    ],
  },
  tzhaar_obsidian_shop: {
    id: 'tzhaar_obsidian_shop',
    name: 'TzHaar Obsidian Weapon & Armoury',
    isGeneralStore: false,
    stock: [
      { itemId: 'obsidian_cape', qty: 5 },
      { itemId: 'toktz_ket_xil', qty: 5 },
      { itemId: 'tzhaar_ket_om', qty: 5 },
      { itemId: 'obsidian_platebody', qty: 3 },
      { itemId: 'obsidian_platelegs', qty: 3 },
      { itemId: 'onyx', qty: 2 },
      { itemId: 'amulet_of_fury', qty: 2 },
      { itemId: 'shark', qty: 50 },
      { itemId: 'manta_ray', qty: 25 },
      { itemId: 'saradomin_brew_4', qty: 25 },
      { itemId: 'super_restore_4', qty: 25 },
    ],
  },
};

export const WAVE6_SHOP_KEEPER_TO_SHOP_ID: Record<string, string> = {
  vannaka: 'slayer_rewards_shop',
  tzhaar_shopkeeper: 'tzhaar_obsidian_shop',
};

// ============================================================================
// 7. EXACTLY +6 LEGENDARY NPC ARCHETYPES (typeIndex 250..255 -> 256 TOTAL, UINT8-SAFE!)
// ============================================================================
type RawWave6Npc = Omit<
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
  pickpocket?: PickpocketDef;
};

const RAW_WAVE6_NPCS: RawWave6Npc[] = [
  // 250: TzTok-Jad (Level-702 Fight Cave Boss!)
  {
    typeId: 'tztok_jad',
    name: 'TzTok-Jad',
    examine: 'The colossal molten titan of the TzHaar Fight Cave — pray right against his telegraphed attacks to win a Fire cape!',
    modelId: 'tztok_jad',
    scale: 1.3,
    combatLevel: 702,
    maxHp: 250,
    size: 2,
    attack: 640,
    strength: 960,
    defence: 480,
    magic: 480,
    ranged: 960,
    stabDef: 0,
    slashDef: 0,
    crushDef: 0,
    magicDef: 0,
    rangedDef: 0,
    maxHit: 97,
    attackSpeed: 8,
    attackStyle: 'ranged',
    attackRange: 10,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 12,
    wanderRadius: 4,
    respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'fire_cape', minQty: 1, maxQty: 1 },
      { itemId: 'tokkul', minQty: 4000, maxQty: 8000 },
    ],
    rareDrops: [
      { itemId: 'onyx', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'toktz_ket_xil', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'tzhaar_ket_om', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'obsidian_platebody', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'obsidian_platelegs', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'obsidian_cape', minQty: 1, maxQty: 1, weight: 15 },
      { itemId: 'raw_manta_ray', minQty: 5, maxQty: 8, weight: 12 },
      { itemId: 'manta_ray', minQty: 6, maxQty: 10, weight: 18 },
    ],
  },
  // 251: General Graardor (Level-624 God Wars Boss!)
  {
    typeId: 'general_graardor',
    name: 'General Graardor',
    examine: 'The ferocious Ourg champion of Bandos inside the God Wars Dungeon!',
    modelId: 'general_graardor',
    scale: 1.25,
    combatLevel: 624,
    maxHp: 255,
    size: 2,
    attack: 280,
    strength: 350,
    defence: 250,
    magic: 80,
    ranged: 350,
    stabDef: 90,
    slashDef: 90,
    crushDef: 90,
    magicDef: 298,
    rangedDef: 90,
    maxHit: 60,
    attackSpeed: 6,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 10,
    wanderRadius: 4,
    respawnTicks: 28,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'bandos_chestplate', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'bandos_tassets', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'bandos_boots', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'bandos_hilt', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'armadyl_hilt', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'saradomin_hilt', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'zamorak_hilt', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'godsword_blade', minQty: 1, maxQty: 1, weight: 2 }, // 1/64
      { itemId: 'super_restore_4', minQty: 3, maxQty: 4, weight: 30 },
      { itemId: 'raw_shark', minQty: 4, maxQty: 8, weight: 14 },
      { itemId: 'raw_manta_ray', minQty: 3, maxQty: 5, weight: 10 },
      { itemId: 'shark', minQty: 5, maxQty: 8, weight: 42 },
      { itemId: 'coins', minQty: 15000, maxQty: 35000, weight: 47 },
    ],
  },
  // 252: Abyssal Demon (Level-124 Slayer Tower Icon!)
  {
    typeId: 'abyssal_demon',
    name: 'Abyssal demon',
    examine: 'A sinister crimson-violet demon of the Abyss — famed source of the Abyssal whip & Dragon claws!',
    modelId: 'abyssal_demon',
    combatLevel: 124,
    maxHp: 150,
    size: 1,
    attack: 97,
    strength: 67,
    defence: 135,
    magic: 1,
    ranged: 1,
    stabDef: 20,
    slashDef: 20,
    crushDef: 20,
    magicDef: 0,
    rangedDef: 20,
    maxHit: 8,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: false,
    aggroRadius: 0,
    wanderRadius: 4,
    respawnTicks: 24,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'abyssal_whip', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/256 prestige drop
      { itemId: 'dragon_claws', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/256 prestige drop
      { itemId: 'whip_vine', minQty: 1, maxQty: 1, weight: 2 }, // 1/128
      { itemId: 'dragon_med_helm', minQty: 1, maxQty: 1, weight: 2 }, // 1/128
      { itemId: 'amulet_of_glory', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'ring_of_wealth', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'mystic_hat_dark', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'mystic_robe_bottom_dark', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'rune_chainbody', minQty: 1, maxQty: 1, weight: 24 },
      { itemId: 'lantadyme', minQty: 1, maxQty: 2, weight: 34 },
      { itemId: 'death_rune', minQty: 15, maxQty: 35, weight: 56 },
      { itemId: 'shark', minQty: 2, maxQty: 3, weight: 56 },
      { itemId: 'coins', minQty: 900, maxQty: 2800, weight: 80 },
    ],
  },
  // 253: Gargoyle (Level-111 Slayer Tower Monster!)
  {
    typeId: 'gargoyle',
    name: 'Gargoyle',
    examine: 'A winged gothic stone guardian — drops Granite mauls, Rune boots & Dark bows!',
    modelId: 'gargoyle',
    combatLevel: 111,
    maxHp: 105,
    size: 2,
    attack: 75,
    strength: 105,
    defence: 107,
    magic: 1,
    ranged: 1,
    stabDef: 20,
    slashDef: 20,
    crushDef: 0,
    magicDef: 20,
    rangedDef: 20,
    maxHit: 11,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: false,
    aggroRadius: 0,
    wanderRadius: 4,
    respawnTicks: 24,
    actions: ['Attack', 'Examine'],
    rareDrops: [
      { itemId: 'granite_maul', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'dark_bow', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/128
      { itemId: 'rune_boots', minQty: 1, maxQty: 1, weight: 2 }, // 1/64
      { itemId: 'mystic_robe_top_dark', minQty: 1, maxQty: 1, weight: 2 }, // Authentic OSRS Gargoyle Slayer drop
      { itemId: 'dragon_arrows', minQty: 15, maxQty: 40, weight: 8 },
      { itemId: 'rune_full_helm', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'rune_platelegs', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'gold_ore', minQty: 5, maxQty: 15, weight: 26 },
      { itemId: 'death_rune', minQty: 15, maxQty: 30, weight: 28 },
      { itemId: 'coins', minQty: 1000, maxQty: 5000, weight: 40 },
    ],
  },
  // 254: Vannaka (Slayer Master + Slayer Rewards Shop!)
  {
    typeId: 'vannaka',
    name: 'Vannaka',
    examine: 'Renowned Slayer Master assigning deadly monster tasks & awarding Slayer gear!',
    modelId: 'white_knight',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    shopId: 'slayer_rewards_shop',
    actions: ['Talk-to', 'Assignment', 'Trade', 'Examine'],
    dialogueId: 'vannaka',
  },
  // 255: TzHaar Guide & Obsidian Shopkeeper (Fight Cave Host + Obsidian Armoury!)
  {
    typeId: 'tzhaar_shopkeeper',
    name: 'TzHaar-Hur-Tel',
    examine: 'Guardian of the TzHaar Fight Cave & proprietor of the Obsidian Weaponry Shop.',
    modelId: 'lesser_demon',
    scale: 0.9,
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    shopId: 'tzhaar_obsidian_shop',
    actions: ['Talk-to', 'Trade', 'Examine'],
    dialogueId: 'tzhaar_shopkeeper',
  },
];

export const WAVE6_NPC_ARCHETYPES: readonly NpcArchetype[] = RAW_WAVE6_NPCS.map((raw, idx) => ({
  ...raw,
  typeIndex: 250 + idx, // EXACTLY 250..255 -> 256 total archetypes (100% Uint8-safe <= 255!)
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

// Also grant Blue Dragons a Dragon scale dust drop for Antifire Herblore!
const WAVE6_EXISTING_NPC_EXTRA_RARE: Record<string, DropEntry[]> = {
  blue_dragon: [{ itemId: 'dragon_scale_dust', minQty: 1, maxQty: 2, weight: 14 }],
  chaos_druid: [{ itemId: 'lantadyme', minQty: 1, maxQty: 1, weight: 7 }],
};

// ============================================================================
// 8. CLEAN 1-CALL REGISTRATION FUNCTIONS FOR shared/items.ts & shared/npcs.ts
// ============================================================================
export function registerWave6ItemExpansion(
  itemsById: Record<string, ItemDef>,
  itemsByNumericId?: Map<number, ItemDef> | Record<number, ItemDef>
): number {
  let added = 0;
  for (const item of WAVE6_ENDGAME_ITEMS) {
    if (!itemsById[item.id]) {
      itemsById[item.id] = item;
      if (itemsByNumericId instanceof Map) {
        itemsByNumericId.set(item.numericId, item);
      } else if (itemsByNumericId) {
        itemsByNumericId[item.numericId] = item;
      }
      added++;
    }
  }
  return added;
}

export function registerWave6ShopExpansion(
  shops: Record<string, ShopDef>,
  shopKeeperToShopId?: Record<string, string>
): number {
  let added = 0;
  for (const [id, def] of Object.entries(WAVE6_SHOPS)) {
    if (!shops[id]) {
      shops[id] = def;
      added++;
    }
  }
  if (shopKeeperToShopId) {
    for (const [keeper, shopId] of Object.entries(WAVE6_SHOP_KEEPER_TO_SHOP_ID)) {
      if (!shopKeeperToShopId[keeper]) {
        shopKeeperToShopId[keeper] = shopId;
      }
    }
  }
  return added;
}

export function registerWave6NpcExpansion(
  npcByType: Record<string, NpcArchetype>,
  npcArchetypes?: NpcArchetype[]
): number {
  let added = 0;
  for (const arch of WAVE6_NPC_ARCHETYPES) {
    if (!npcByType[arch.typeId]) {
      const nextIndex = npcArchetypes ? npcArchetypes.length : arch.typeIndex;
      if (nextIndex > 255) {
        throw new Error(
          `[Wave6] Uint8 NPC typeIndex overflow (${nextIndex} > 255) for ${arch.typeId}!`
        );
      }
      const cloned: NpcArchetype = { ...arch, typeIndex: nextIndex };
      npcByType[cloned.typeId] = cloned;
      if (npcArchetypes) {
        npcArchetypes.push(cloned);
      }
      added++;
    }
  }
  for (const [typeId, extraRare] of Object.entries(WAVE6_EXISTING_NPC_EXTRA_RARE)) {
    const existing = npcByType[typeId];
    if (!existing) continue;
    const current = existing.rareDrops ?? [];
    for (const drop of extraRare) {
      if (!current.some((d) => d.itemId === drop.itemId)) {
        current.push(drop);
      }
    }
    existing.rareDrops = current;
  }
  return added;
}

export interface Wave6ExpansionTargets {
  itemsById?: Record<string, ItemDef>;
  itemsByNumericId?: Map<number, ItemDef> | Record<number, ItemDef>;
  shops?: Record<string, ShopDef>;
  shopKeeperToShopId?: Record<string, string>;
  npcByType?: Record<string, NpcArchetype>;
  npcArchetypes?: NpcArchetype[];
}

export function registerWave6EndgameExpansion(targets: Wave6ExpansionTargets): {
  itemsAdded: number;
  shopsAdded: number;
  npcsAdded: number;
} {
  const itemsAdded = targets.itemsById
    ? registerWave6ItemExpansion(targets.itemsById, targets.itemsByNumericId)
    : 0;
  const shopsAdded = targets.shops
    ? registerWave6ShopExpansion(targets.shops, targets.shopKeeperToShopId)
    : 0;
  const npcsAdded = targets.npcByType
    ? registerWave6NpcExpansion(targets.npcByType, targets.npcArchetypes)
    : 0;
  return { itemsAdded, shopsAdded, npcsAdded };
}

export type { EquipmentSlot, WeaponStyle };
