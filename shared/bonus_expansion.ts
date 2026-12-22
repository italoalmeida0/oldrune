// Wave 4 Iconic Member-Origin Bonus Expansion (100% FREE FOR ALL PLAYERS!)
// Strictly additive module (numericId 800..896, dense Uint8-safe NPC typeIndex 229..249 -> 250 total <= 255!).
// Zero circular TDZ: runtime value import ONLY from ./types.js; all item/npc/skill imports are type-only.
//
// Contains:
//  - +97 iconic free bonus items: Dragon Gear, Abyssal Whip, Granite Maul, Rune Crossbow & Diamond Bolts (e),
//    Ancient/Iban's Staves, Fire & Obsidian Capes, Amulet of Fury, Dagannoth Rings (Berserker/Archers/Seers),
//    Bronze->Dragon Defenders (8), Complete Barrows Brothers Sets (24 pieces across all 6 brothers),
//    Blue/Red/Black Dragonhide & Black D'hide armour, Sharks/Manta Rays, Saradomin Brews & Super Restores,
//    Herblore herbs & secondaries, Giant Mole & KBD drops, Dramen Branch/Staff, Druidic Ritual Enchanted Meats.
//  - +3 authentic bonus shops (60 total): Zanaris Dragon Market, Warriors' Guild Food & Potions, Taverley Herblore.
//  - +21 bonus NPC archetypes (250 total, Uint8-safe): King Black Dragon, Giant Mole, Cyclops, Blue Dragon,
//    Hellhound, Black Demon, all 6 Barrows Brothers (Dharok/Ahrim/Karil/Verac/Torag/Guthan), Kaqemeex, Sanfew,
//    Shamus, Tree Spirit, Kamfreena, Fairy Shopkeeper, Jatix, Lidio, and Lost City Adventurer.

import {
  METAL_TIER_COLORS,
  type EquipmentSlot,
  type MetalTier,
  type WeaponStyle,
} from './types.js';
import type {
  CookingRecipe,
  CraftingRecipe,
  ItemBonuses,
  ItemDef,
  ShopDef,
  SpecialAttackDef,
} from './items.js';
import type { DropEntry, NpcArchetype, PickpocketDef } from './npcs.js';

type RawBonusItem = Omit<
  ItemDef,
  'numericId' | 'highAlch' | 'lowAlch' | 'metalTier' | 'tradeable' | 'noteable'
> & {
  metalTier?: MetalTier;
  tradeable?: boolean;
  noteable?: boolean;
};

const RAW_BONUS_ITEMS: RawBonusItem[] = [];

function addBonusItem(spec: RawBonusItem): void {
  RAW_BONUS_ITEMS.push(spec);
}

// ============================================================================
// 1. DRAGON WEAPONS, ARMOUR, BOOTS, PICKAXE & DRAGONFIRE SHIELD (14 NEW ITEMS)
//    (dragon_dagger, dragon_scimitar, dragon_med_helm already exist -> patched below)
// ============================================================================
addBonusItem({
  id: 'dragon_longsword',
  name: 'Dragon longsword',
  examine: 'A razor-sharp crimson blade forged in Zanaris (Cleave special: 25% energy, +25% max hit!).',
  stackable: false,
  weightKg: 1.8,
  value: 100000,
  equipSlot: 'weapon',
  attackSpeed: 5,
  attackRange: 1,
  weaponStyle: 'longsword',
  metalTier: 'dragon',
  equipMeshId: 'wpn_longsword',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  specialAttack: {
    id: 'cleave',
    name: 'Cleave',
    energyCost: 25,
    accuracyMult: 1.25,
    damageMult: 1.25,
    hits: 1,
  },
  bonuses: { stabAtk: 58, slashAtk: 69, crushAtk: -2, slashDef: 3, crushDef: 2, meleeStr: 71 },
});

addBonusItem({
  id: 'dragon_dagger_p',
  name: 'Dragon dagger(p++)',
  examine: 'A wickedly poisoned crimson dagger with the iconic Puncture double-hit special!',
  stackable: false,
  weightKg: 0.4,
  value: 30000,
  equipSlot: 'weapon',
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'dagger',
  metalTier: 'dragon',
  equipMeshId: 'wpn_dds',
  colorHex: '#9C1822',
  reqLevels: { attack: 60 },
  specialAttack: {
    id: 'puncture',
    name: 'Puncture',
    energyCost: 25,
    accuracyMult: 1.15,
    damageMult: 1.15,
    hits: 2,
  },
  bonuses: { stabAtk: 40, slashAtk: 25, crushAtk: -4, magicAtk: 1, magicDef: 1, meleeStr: 40 },
});

addBonusItem({
  id: 'dragon_battleaxe',
  name: 'Dragon battleaxe',
  examine: 'A brutal crimson war axe. Unleash Rampage (100% spec) to roar +15% Strength!',
  stackable: false,
  weightKg: 2.2,
  value: 200000,
  equipSlot: 'weapon',
  attackSpeed: 6,
  attackRange: 1,
  weaponStyle: 'battleaxe',
  metalTier: 'dragon',
  equipMeshId: 'wpn_battleaxe',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  specialAttack: {
    id: 'rampage',
    name: 'Rampage',
    energyCost: 100,
    accuracyMult: 1.0,
    damageMult: 1.0,
    hits: 1,
    boostStrPct: 0.15,
  },
  bonuses: { stabAtk: -2, slashAtk: 70, crushAtk: 65, slashDef: 1, meleeStr: 85 },
});

addBonusItem({
  id: 'dragon_2h_sword',
  name: 'Dragon 2h sword',
  examine: 'A colossal two-handed dragon-forged greatsword.',
  stackable: false,
  weightKg: 3.6,
  value: 220000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 7,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'dragon',
  equipMeshId: 'wpn_2h_sword',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  bonuses: { stabAtk: -4, slashAtk: 92, crushAtk: 80, meleeStr: 93 },
});

addBonusItem({
  id: 'dragon_mace',
  name: 'Dragon mace',
  examine: 'A holy spiked dragon mace with strong Prayer and Crush bonuses.',
  stackable: false,
  weightKg: 1.8,
  value: 50000,
  equipSlot: 'weapon',
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'mace',
  metalTier: 'dragon',
  equipMeshId: 'wpn_mace',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  bonuses: { stabAtk: 31, slashAtk: -2, crushAtk: 60, meleeStr: 55, prayer: 5 },
});

addBonusItem({
  id: 'dragon_full_helm',
  name: 'Dragon full helm',
  examine: 'A magnificent crowned full helmet forged from ancient dragon metal.',
  stackable: false,
  weightKg: 2.7,
  value: 150000,
  equipSlot: 'head',
  metalTier: 'dragon',
  equipMeshId: 'helm_full',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: 45, slashDef: 48, crushDef: 43, magicDef: -1, rangedDef: 44 },
});

addBonusItem({
  id: 'dragon_chainbody',
  name: 'Dragon chainbody',
  examine: 'Supple crimson dragon-metal rings offering formidable crush protection.',
  stackable: false,
  weightKg: 6.8,
  value: 250000,
  equipSlot: 'body',
  metalTier: 'dragon',
  equipMeshId: 'armor_chainbody',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -15, stabDef: 82, slashDef: 98, crushDef: 104, magicDef: -3, rangedDef: 80 },
});

addBonusItem({
  id: 'dragon_platelegs',
  name: 'Dragon platelegs',
  examine: 'Gleaming crimson dragon leg armour.',
  stackable: false,
  weightKg: 9.0,
  value: 270000,
  equipSlot: 'legs',
  metalTier: 'dragon',
  equipMeshId: 'armor_platelegs',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 68, slashDef: 66, crushDef: 63, magicDef: -4, rangedDef: 66 },
});

addBonusItem({
  id: 'dragon_plateskirt',
  name: 'Dragon plateskirt',
  examine: 'Gleaming crimson dragon plated skirt.',
  stackable: false,
  weightKg: 8.0,
  value: 270000,
  equipSlot: 'legs',
  metalTier: 'dragon',
  equipMeshId: 'armor_platelegs',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 68, slashDef: 66, crushDef: 63, magicDef: -4, rangedDef: 66 },
});

addBonusItem({
  id: 'dragon_sq_shield',
  name: 'Dragon sq shield',
  examine: 'An ancient dragon-metal square shield.',
  stackable: false,
  weightKg: 3.6,
  value: 500000,
  equipSlot: 'shield',
  metalTier: 'dragon',
  equipMeshId: 'shield_sq',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -4, rangedAtk: -1, stabDef: 50, slashDef: 52, crushDef: 48, magicDef: -1, rangedDef: 50 },
});

addBonusItem({
  id: 'dragon_boots',
  name: 'Dragon boots',
  examine: 'Iconic spiked crimson combat boots granting +4 Melee Strength!',
  stackable: false,
  weightKg: 0.4,
  value: 180000,
  equipSlot: 'feet',
  metalTier: 'dragon',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { defence: 60 },
  bonuses: { magicAtk: -3, rangedAtk: -1, stabDef: 16, slashDef: 17, crushDef: 18, rangedDef: 0, meleeStr: 4 },
});

addBonusItem({
  id: 'dragon_pickaxe',
  name: 'Dragon pickaxe',
  examine: 'An extraordinarily fast dragon-forged mining pickaxe.',
  stackable: false,
  weightKg: 2.2,
  value: 100000,
  equipSlot: 'weapon',
  attackSpeed: 5,
  attackRange: 1,
  weaponStyle: 'pickaxe',
  metalTier: 'dragon',
  equipMeshId: 'wpn_pickaxe',
  colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60, mining: 61 },
  pickaxeTier: { miningLevel: 61, cycleTicks: 2 },
  bonuses: { stabAtk: 38, slashAtk: -2, crushAtk: 32, meleeStr: 42 },
});

addBonusItem({
  id: 'draconic_visage',
  name: 'Draconic visage',
  examine: 'A smouldering ancient dragon visage! Combine with an Anti-dragon shield to forge a Dragonfire shield.',
  stackable: false,
  weightKg: 2.0,
  value: 750000,
  metalTier: 'dragon',
  colorHex: '#3A2A2E',
});

addBonusItem({
  id: 'dragonfire_shield',
  name: 'Dragonfire shield',
  examine: 'A fearsome visage-forged shield providing supreme Defence, +7 Strength, and full dragonfire protection!',
  stackable: false,
  weightKg: 7.0,
  value: 2000000,
  equipSlot: 'shield',
  metalTier: 'dragon',
  equipMeshId: 'shield_dfs',
  colorHex: '#B8341E',
  reqLevels: { defence: 75 },
  bonuses: {
    magicAtk: -10,
    rangedAtk: -5,
    stabDef: 70,
    slashDef: 75,
    crushDef: 72,
    magicDef: 10,
    rangedDef: 72,
    meleeStr: 7,
  },
});

// ============================================================================
// 2. ICONIC ENDGAME WEAPONS, AMMO, CAPES, AMULETS & RINGS (13 NEW ITEMS)
// ============================================================================
addBonusItem({
  id: 'abyssal_whip',
  name: 'Abyssal whip',
  examine: 'A legendary segmented crimson whip from the Abyss (Energy Drain special: 50% energy!).',
  stackable: false,
  weightKg: 0.4,
  value: 120000,
  equipSlot: 'weapon',
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'scimitar',
  metalTier: 'dragon',
  equipMeshId: 'wpn_abyssal_whip',
  colorHex: '#9C1A24',
  reqLevels: { attack: 70 },
  specialAttack: {
    id: 'energy_drain',
    name: 'Energy Drain',
    energyCost: 50,
    accuracyMult: 1.25,
    damageMult: 1.0,
    hits: 1,
    drainRunPct: 0.1,
  },
  bonuses: { slashAtk: 82, meleeStr: 82 },
});

addBonusItem({
  id: 'granite_maul',
  name: 'Granite maul',
  examine: 'A massive stone war maul (Quick Smash special: 50% energy for an instant bonus smash!).',
  stackable: false,
  weightKg: 4.5,
  value: 50000,
  equipSlot: 'weapon',
  twoHanded: true,
  attackSpeed: 7,
  attackRange: 1,
  weaponStyle: 'two_handed',
  metalTier: 'granite',
  equipMeshId: 'wpn_granite_maul',
  colorHex: METAL_TIER_COLORS.granite,
  reqLevels: { attack: 50, strength: 50 },
  specialAttack: {
    id: 'quick_smash',
    name: 'Quick Smash',
    energyCost: 50,
    accuracyMult: 1.0,
    damageMult: 1.0,
    hits: 2,
    instantHit: true,
  },
  bonuses: { crushAtk: 81, meleeStr: 79 },
});

addBonusItem({
  id: 'rune_crossbow',
  name: 'Rune crossbow',
  examine: 'A powerful one-handed runite crossbow capable of firing enchanted bolts alongside a shield!',
  stackable: false,
  weightKg: 6.0,
  value: 16200,
  equipSlot: 'weapon',
  twoHanded: false,
  attackSpeed: 5,
  attackRange: 7,
  weaponStyle: 'shortbow',
  metalTier: 'rune',
  equipMeshId: 'wpn_shortbow',
  colorHex: METAL_TIER_COLORS.rune,
  reqLevels: { ranged: 61 },
  bonuses: { rangedAtk: 90 },
});

addBonusItem({
  id: 'diamond_bolts_e',
  name: 'Diamond bolts (e)',
  examine: 'Enchanted adamant diamond bolts that can pierce straight through heavy armour!',
  stackable: true,
  noteable: false,
  weightKg: 0,
  value: 350,
  equipSlot: 'ammo',
  metalTier: 'adamant',
  colorHex: '#DFF4FF',
  reqLevels: { ranged: 61 },
  bonuses: { rangedStr: 105 },
});

addBonusItem({
  id: 'bolt_rack',
  name: 'Bolt rack',
  examine: 'Heavy barrows crossbow bolts fired by Karil\'s repeating crossbow.',
  stackable: true,
  noteable: false,
  weightKg: 0,
  value: 50,
  equipSlot: 'ammo',
  metalTier: 'barrows',
  colorHex: METAL_TIER_COLORS.barrows,
  reqLevels: { ranged: 70 },
  bonuses: { rangedStr: 55 },
});

addBonusItem({
  id: 'ancient_staff',
  name: 'Ancient staff',
  examine: 'A dark Zarosian staff radiating potent arcane accuracy (+15 Magic attack).',
  stackable: false,
  weightKg: 2.0,
  value: 80000,
  equipSlot: 'weapon',
  attackSpeed: 4,
  attackRange: 1,
  weaponStyle: 'staff',
  metalTier: 'obsidian',
  equipMeshId: 'wpn_staff',
  colorHex: '#4E2A6E',
  reqLevels: { attack: 50, magic: 50 },
  bonuses: { stabAtk: 10, slashAtk: -1, crushAtk: 40, magicAtk: 15, magicDef: 15, meleeStr: 50, prayer: -1 },
});

addBonusItem({
  id: 'ibans_staff',
  name: "Iban's staff",
  examine: 'A cursed obsidian-tipped mage staff surging with dark flame.',
  stackable: false,
  weightKg: 2.0,
  value: 40000,
  equipSlot: 'weapon',
  attackSpeed: 5,
  attackRange: 1,
  weaponStyle: 'staff',
  metalTier: 'obsidian',
  equipMeshId: 'wpn_staff',
  colorHex: '#7A1C1C',
  reqLevels: { attack: 50, magic: 50 },
  bonuses: { stabAtk: 7, slashAtk: -1, crushAtk: 25, magicAtk: 10, magicDef: 10, meleeStr: 50 },
});

addBonusItem({
  id: 'fire_cape',
  name: 'Fire cape',
  examine: 'A cape forged of flowing molten lava! Iconic symbol of combat mastery.',
  stackable: false,
  tradeable: false,
  weightKg: 0.4,
  value: 60000,
  equipSlot: 'cape',
  metalTier: 'dragon',
  equipMeshId: 'cape_fire',
  colorHex: '#FF5E14',
  bonuses: {
    stabAtk: 1,
    slashAtk: 1,
    crushAtk: 1,
    magicAtk: 1,
    rangedAtk: 1,
    stabDef: 11,
    slashDef: 11,
    crushDef: 11,
    magicDef: 11,
    rangedDef: 11,
    meleeStr: 4,
    prayer: 2,
  },
});

addBonusItem({
  id: 'obsidian_cape',
  name: 'Obsidian cape',
  examine: 'A heavy volcanic TzHaar cape offering solid all-around Defence.',
  stackable: false,
  weightKg: 0.4,
  value: 60000,
  equipSlot: 'cape',
  metalTier: 'obsidian',
  equipMeshId: 'cape_classic',
  colorHex: METAL_TIER_COLORS.obsidian,
  bonuses: { stabDef: 9, slashDef: 9, crushDef: 9, magicDef: 9, rangedDef: 9 },
});

addBonusItem({
  id: 'amulet_of_fury',
  name: 'Amulet of fury',
  examine: 'A glowing onyx amulet radiating overwhelming power across every combat style.',
  stackable: false,
  weightKg: 0.1,
  value: 300000,
  equipSlot: 'neck',
  metalTier: 'obsidian',
  equipMeshId: 'amulet',
  colorHex: '#D84E1E',
  bonuses: {
    stabAtk: 10,
    slashAtk: 10,
    crushAtk: 10,
    magicAtk: 10,
    rangedAtk: 10,
    stabDef: 15,
    slashDef: 15,
    crushDef: 15,
    magicDef: 15,
    rangedDef: 15,
    meleeStr: 8,
    prayer: 5,
  },
});

addBonusItem({
  id: 'berserker_ring',
  name: 'Berserker ring',
  examine: 'A wild Fremennik combat ring granting +4 Melee Strength!',
  stackable: false,
  weightKg: 0.05,
  value: 10000,
  equipSlot: 'ring',
  metalTier: 'obsidian',
  colorHex: '#6E2420',
  bonuses: { crushDef: 4, meleeStr: 4 },
});

addBonusItem({
  id: 'archers_ring',
  name: 'Archers ring',
  examine: 'A keen Fremennik ring enhancing Ranged accuracy and defence.',
  stackable: false,
  weightKg: 0.05,
  value: 10000,
  equipSlot: 'ring',
  metalTier: 'dhide_green',
  colorHex: '#2A7A42',
  bonuses: { rangedAtk: 4, rangedDef: 4 },
});

addBonusItem({
  id: 'seers_ring',
  name: 'Seers ring',
  examine: 'A mystical Fremennik ring enhancing Magic accuracy and defence.',
  stackable: false,
  weightKg: 0.05,
  value: 10000,
  equipSlot: 'ring',
  metalTier: 'wizard_blue',
  colorHex: '#3A74D8',
  bonuses: { magicAtk: 6, magicDef: 6 },
});

// ============================================================================
// 3. WARRIORS' GUILD DEFENDERS: BRONZE -> DRAGON (8 OFF-HAND SHIELDS)
// ============================================================================
export const DEFENDER_LADDER = [
  'bronze_defender',
  'iron_defender',
  'steel_defender',
  'black_defender',
  'mithril_defender',
  'adamant_defender',
  'rune_defender',
  'dragon_defender',
] as const;

export type DefenderItemId = (typeof DEFENDER_LADDER)[number];

const DEFENDER_SPECS: readonly {
  id: DefenderItemId;
  name: string;
  tier: MetalTier;
  reqDef: number;
  value: number;
  stab: number;
  slash: number;
  crush: number;
  stabDef: number;
  slashDef: number;
  crushDef: number;
  str: number;
}[] = [
  { id: 'bronze_defender', name: 'Bronze defender', tier: 'bronze', reqDef: 1, value: 100, stab: 3, slash: 4, crush: 2, stabDef: 3, slashDef: 4, crushDef: 2, str: 0 },
  { id: 'iron_defender', name: 'Iron defender', tier: 'iron', reqDef: 1, value: 250, stab: 5, slash: 6, crush: 4, stabDef: 5, slashDef: 6, crushDef: 4, str: 1 },
  { id: 'steel_defender', name: 'Steel defender', tier: 'steel', reqDef: 5, value: 600, stab: 7, slash: 8, crush: 6, stabDef: 7, slashDef: 8, crushDef: 6, str: 2 },
  { id: 'black_defender', name: 'Black defender', tier: 'black', reqDef: 10, value: 1200, stab: 9, slash: 10, crush: 8, stabDef: 9, slashDef: 10, crushDef: 8, str: 2 },
  { id: 'mithril_defender', name: 'Mithril defender', tier: 'mithril', reqDef: 20, value: 3000, stab: 10, slash: 11, crush: 9, stabDef: 10, slashDef: 11, crushDef: 9, str: 3 },
  { id: 'adamant_defender', name: 'Adamant defender', tier: 'adamant', reqDef: 30, value: 9000, stab: 13, slash: 14, crush: 12, stabDef: 13, slashDef: 14, crushDef: 12, str: 4 },
  { id: 'rune_defender', name: 'Rune defender', tier: 'rune', reqDef: 40, value: 25000, stab: 20, slash: 19, crush: 18, stabDef: 20, slashDef: 19, crushDef: 18, str: 5 },
  { id: 'dragon_defender', name: 'Dragon defender', tier: 'dragon', reqDef: 60, value: 85000, stab: 25, slash: 24, crush: 23, stabDef: 25, slashDef: 24, crushDef: 23, str: 6 },
];

for (const d of DEFENDER_SPECS) {
  addBonusItem({
    id: d.id,
    name: d.name,
    examine: `An off-hand Warriors' Guild parrying blade won from the Cyclops Arena.`,
    stackable: false,
    tradeable: false,
    weightKg: 0.9,
    value: d.value,
    equipSlot: 'shield',
    metalTier: d.tier,
    equipMeshId: 'shield_defender',
    colorHex: METAL_TIER_COLORS[d.tier],
    reqLevels: d.reqDef > 1 ? { attack: d.reqDef, defence: d.reqDef } : undefined,
    bonuses: {
      stabAtk: d.stab,
      slashAtk: d.slash,
      crushAtk: d.crush,
      magicAtk: -3,
      rangedAtk: -2,
      stabDef: d.stabDef,
      slashDef: d.slashDef,
      crushDef: d.crushDef,
      magicDef: -3,
      rangedDef: -2,
      meleeStr: d.str,
    },
  });
}

// ============================================================================
// 4. BARROWS BROTHERS GEAR — ALL 6 BROTHERS COMPLETE (24 ICONIC ITEMS!)
// ============================================================================
// 4A. Dharok the Wretched (Berserker Greataxe set)
addBonusItem({ id: 'dharoks_helm', name: "Dharok's helm", examine: "Dharok the Wretched's horned iron war helm.", stackable: false, weightKg: 2.7, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'helm_barrows', colorHex: '#5A5044', reqLevels: { defence: 70 }, bonuses: { magicAtk: -3, rangedAtk: -1, stabDef: 51, slashDef: 53, crushDef: 50, magicDef: -1, rangedDef: 50 } });
addBonusItem({ id: 'dharoks_platebody', name: "Dharok's platebody", examine: "Dharok the Wretched's scarred heavy platebody.", stackable: false, weightKg: 9.9, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'armor_platebody', colorHex: '#5A5044', reqLevels: { defence: 70 }, bonuses: { magicAtk: -30, rangedAtk: -10, stabDef: 120, slashDef: 118, crushDef: 107, magicDef: -6, rangedDef: 117 } });
addBonusItem({ id: 'dharoks_platelegs', name: "Dharok's platelegs", examine: "Dharok the Wretched's scarred platelegs.", stackable: false, weightKg: 9.0, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#5A5044', reqLevels: { defence: 70 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 85, slashDef: 83, crushDef: 79, magicDef: -4, rangedDef: 82 } });
addBonusItem({ id: 'dharoks_greataxe', name: "Dharok's greataxe", examine: "Dharok's colossal two-handed war axe — hits harder the lower your HP!", stackable: false, weightKg: 3.6, value: 208000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 7, attackRange: 1, weaponStyle: 'two_handed', metalTier: 'barrows', equipMeshId: 'wpn_dharok_axe', colorHex: '#5A5044', reqLevels: { attack: 70, strength: 70 }, bonuses: { stabAtk: -4, slashAtk: 103, crushAtk: 95, meleeStr: 105 } });

// 4B. Ahrim the Blighted (High-tier Magic set)
addBonusItem({ id: 'ahrims_hood', name: "Ahrim's hood", examine: "Ahrim the Blighted's dark blighted mage hood.", stackable: false, weightKg: 1.5, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'hat_wizard', colorHex: '#48403A', reqLevels: { magic: 70, defence: 70 }, bonuses: { magicAtk: 6, stabDef: 16, slashDef: 14, crushDef: 17, magicDef: 6 } });
addBonusItem({ id: 'ahrims_robetop', name: "Ahrim's robetop", examine: "Ahrim the Blighted's armoured mage robetop.", stackable: false, weightKg: 4.5, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'robe_top', colorHex: '#48403A', reqLevels: { magic: 70, defence: 70 }, bonuses: { magicAtk: 30, stabDef: 52, slashDef: 37, crushDef: 63, magicDef: 30 } });
addBonusItem({ id: 'ahrims_robeskirt', name: "Ahrim's robeskirt", examine: "Ahrim the Blighted's armoured mage robeskirt.", stackable: false, weightKg: 3.5, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#48403A', reqLevels: { magic: 70, defence: 70 }, bonuses: { magicAtk: 22, stabDef: 35, slashDef: 25, crushDef: 42, magicDef: 22 } });
addBonusItem({ id: 'ahrims_staff', name: "Ahrim's staff", examine: "Ahrim's arcane war staff granting +15 Magic attack and +5% Magic damage!", stackable: false, weightKg: 2.0, value: 170000, equipSlot: 'weapon', attackSpeed: 6, attackRange: 1, weaponStyle: 'staff', metalTier: 'barrows', equipMeshId: 'wpn_staff', colorHex: '#48403A', reqLevels: { magic: 70, attack: 70 }, bonuses: { stabAtk: 12, slashAtk: -1, crushAtk: 65, magicAtk: 15, magicDef: 15, meleeStr: 68, magicDmgPct: 5 } });

// 4C. Karil the Tainted (High-tier Magic-Defence Ranged set)
addBonusItem({ id: 'karils_coif', name: "Karil's coif", examine: "Karil the Tainted's dark studded leather coif.", stackable: false, weightKg: 1.5, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'coif_leather', colorHex: '#3E3632', reqLevels: { ranged: 70, defence: 70 }, bonuses: { rangedAtk: 7, magicAtk: -5, stabDef: 15, slashDef: 12, crushDef: 18, magicDef: 15, rangedDef: 15 } });
addBonusItem({ id: 'karils_leathertop', name: "Karil's leathertop", examine: "Karil the Tainted's elite magic-resistant leather coat.", stackable: false, weightKg: 4.5, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'armor_chainbody', colorHex: '#3E3632', reqLevels: { ranged: 70, defence: 70 }, bonuses: { rangedAtk: 30, magicAtk: -15, stabDef: 47, slashDef: 37, crushDef: 51, magicDef: 65, rangedDef: 53 } });
addBonusItem({ id: 'karils_leatherskirt', name: "Karil's leatherskirt", examine: "Karil the Tainted's elite magic-resistant leather skirt.", stackable: false, weightKg: 4.0, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#3E3632', reqLevels: { ranged: 70, defence: 70 }, bonuses: { rangedAtk: 17, magicAtk: -10, stabDef: 32, slashDef: 27, crushDef: 34, magicDef: 35, rangedDef: 36 } });
addBonusItem({ id: 'karils_crossbow', name: "Karil's crossbow", examine: "Karil's rapid-firing repeating crossbow (uses Bolt racks or arrows!).", stackable: false, weightKg: 6.0, value: 170000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 3, attackRange: 8, weaponStyle: 'shortbow', metalTier: 'barrows', equipMeshId: 'wpn_shortbow', colorHex: '#3E3632', reqLevels: { ranged: 70 }, bonuses: { rangedAtk: 84 } });

// 4D. Verac the Defiled (Prayer-Armour & Flail set)
addBonusItem({ id: 'veracs_helm', name: "Verac's helm", examine: "Verac the Defiled's spiked helmet blessed with Prayer bonus.", stackable: false, weightKg: 2.7, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'helm_barrows', colorHex: '#6A6252', reqLevels: { defence: 70 }, bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: 55, slashDef: 58, crushDef: 56, magicDef: -1, rangedDef: 56, prayer: 3 } });
addBonusItem({ id: 'veracs_brassard', name: "Verac's brassard", examine: "Verac the Defiled's light bronze-strapped shoulder armour (+5 Prayer).", stackable: false, weightKg: 5.0, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'armor_chainbody', colorHex: '#6A6252', reqLevels: { defence: 70 }, bonuses: { magicAtk: -15, stabDef: 76, slashDef: 78, crushDef: 82, magicDef: -3, rangedDef: 78, prayer: 5 } });
addBonusItem({ id: 'veracs_plateskirt', name: "Verac's plateskirt", examine: "Verac the Defiled's heavy prayer-blessed skirt (+4 Prayer).", stackable: false, weightKg: 8.0, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#6A6252', reqLevels: { defence: 70 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 85, slashDef: 83, crushDef: 84, magicDef: -4, rangedDef: 84, prayer: 4 } });
addBonusItem({ id: 'veracs_flail', name: "Verac's flail", examine: "Verac's spiked war flail (+6 Prayer, pierces through Prayer & Defence!).", stackable: false, weightKg: 3.0, value: 170000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 5, attackRange: 1, weaponStyle: 'mace', metalTier: 'barrows', equipMeshId: 'wpn_mace', colorHex: '#6A6252', reqLevels: { attack: 70 }, bonuses: { stabAtk: 68, slashAtk: -2, crushAtk: 82, meleeStr: 72, prayer: 6 } });

// 4E. Guthan the Infested (Life-Leech Warspear set)
addBonusItem({ id: 'guthans_helm', name: "Guthan's helm", examine: "Guthan the Infested's menacing horned greathelm.", stackable: false, weightKg: 2.7, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'helm_barrows', colorHex: '#50604E', reqLevels: { defence: 70 }, bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: 54, slashDef: 58, crushDef: 55, magicDef: -1, rangedDef: 55 } });
addBonusItem({ id: 'guthans_platebody', name: "Guthan's platebody", examine: "Guthan the Infested's ancient barrows platebody.", stackable: false, weightKg: 9.9, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'armor_platebody', colorHex: '#50604E', reqLevels: { defence: 70 }, bonuses: { magicAtk: -30, rangedAtk: -10, stabDef: 118, slashDef: 120, crushDef: 108, magicDef: -6, rangedDef: 118 } });
addBonusItem({ id: 'guthans_chainskirt', name: "Guthan's chainskirt", examine: "Guthan the Infested's dark barrows chainskirt.", stackable: false, weightKg: 8.5, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#50604E', reqLevels: { defence: 70 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 83, slashDef: 85, crushDef: 80, magicDef: -4, rangedDef: 82 } });
addBonusItem({ id: 'guthans_warspear', name: "Guthan's warspear", examine: "Guthan's ancient warspear — channels life-leech on strikes!", stackable: false, weightKg: 3.2, value: 170000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 5, attackRange: 1, weaponStyle: 'two_handed', metalTier: 'barrows', equipMeshId: 'wpn_2h', colorHex: '#50604E', reqLevels: { attack: 70 }, bonuses: { stabAtk: 75, slashAtk: 75, crushAtk: 75, meleeStr: 75 } });

// 4F. Torag the Corrupted (Heavy Tank & Hammers set)
addBonusItem({ id: 'torags_helm', name: "Torag's helm", examine: "Torag the Corrupted's fortress-thick war helm.", stackable: false, weightKg: 2.7, value: 103000, equipSlot: 'head', metalTier: 'barrows', equipMeshId: 'helm_barrows', colorHex: '#545862', reqLevels: { defence: 70 }, bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: 55, slashDef: 57, crushDef: 58, magicDef: -1, rangedDef: 56 } });
addBonusItem({ id: 'torags_platebody', name: "Torag's platebody", examine: "Torag the Corrupted's fortress-thick platebody.", stackable: false, weightKg: 9.9, value: 270000, equipSlot: 'body', metalTier: 'barrows', equipMeshId: 'armor_platebody', colorHex: '#545862', reqLevels: { defence: 70 }, bonuses: { magicAtk: -30, rangedAtk: -10, stabDef: 122, slashDef: 122, crushDef: 114, magicDef: -6, rangedDef: 120 } });
addBonusItem({ id: 'torags_platelegs', name: "Torag's platelegs", examine: "Torag the Corrupted's fortress-thick platelegs.", stackable: false, weightKg: 9.0, value: 275000, equipSlot: 'legs', metalTier: 'barrows', equipMeshId: 'armor_platelegs', colorHex: '#545862', reqLevels: { defence: 70 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 86, slashDef: 86, crushDef: 84, magicDef: -4, rangedDef: 85 } });
addBonusItem({ id: 'torags_hammers', name: "Torag's hammers", examine: "Torag's twin corrupted warhammers.", stackable: false, weightKg: 3.8, value: 170000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 5, attackRange: 1, weaponStyle: 'mace', metalTier: 'barrows', equipMeshId: 'wpn_warhammer', colorHex: '#545862', reqLevels: { attack: 70, strength: 70 }, bonuses: { crushAtk: 85, meleeStr: 72 } });

export const BARROWS_REWARD_ITEMS: readonly string[] = [
  'dharoks_helm', 'dharoks_platebody', 'dharoks_platelegs', 'dharoks_greataxe',
  'ahrims_hood', 'ahrims_robetop', 'ahrims_robeskirt', 'ahrims_staff',
  'karils_coif', 'karils_leathertop', 'karils_leatherskirt', 'karils_crossbow',
  'veracs_helm', 'veracs_brassard', 'veracs_plateskirt', 'veracs_flail',
  'guthans_helm', 'guthans_platebody', 'guthans_chainskirt', 'guthans_warspear',
  'torags_helm', 'torags_platebody', 'torags_platelegs', 'torags_hammers',
] as const;

// ============================================================================
// 5. BLUE/RED/BLACK D'HIDE, HIGH-TIER FOOD, POTIONS, HERBS & BOSS/QUEST ITEMS
// ============================================================================
// Dragonhides, Leathers & Black D'hide Set (9 items)
addBonusItem({ id: 'blue_dragonhide', name: 'Blue dragonhide', examine: 'The thick sapphire hide of a Blue Dragon.', stackable: false, weightKg: 3.1, value: 1800, metalTier: 'dhide_blue', colorHex: METAL_TIER_COLORS.dhide_blue });
addBonusItem({ id: 'blue_dragon_leather', name: 'Blue dragon leather', examine: 'Tanned sapphire dragonhide ready to craft.', stackable: false, weightKg: 3.1, value: 1950, metalTier: 'dhide_blue', colorHex: '#2E68B8' });
addBonusItem({ id: 'red_dragonhide', name: 'Red dragonhide', examine: 'The tough crimson hide of a Red Dragon.', stackable: false, weightKg: 3.1, value: 2400, metalTier: 'dhide_red', colorHex: METAL_TIER_COLORS.dhide_red });
addBonusItem({ id: 'red_dragon_leather', name: 'Red dragon leather', examine: 'Tanned crimson dragonhide ready to craft.', stackable: false, weightKg: 3.1, value: 2600, metalTier: 'dhide_red', colorHex: '#A62828' });
addBonusItem({ id: 'black_dragonhide', name: 'Black dragonhide', examine: 'The jet-black hide of a fearsome Black Dragon or King Black Dragon.', stackable: false, weightKg: 3.1, value: 3200, metalTier: 'dhide_black', colorHex: METAL_TIER_COLORS.dhide_black });
addBonusItem({ id: 'black_dragon_leather', name: 'Black dragon leather', examine: 'Tanned black dragonhide ready to craft elite ranger armour.', stackable: false, weightKg: 3.1, value: 3500, metalTier: 'dhide_black', colorHex: '#30343C' });
addBonusItem({ id: 'black_dhide_vambs', name: "Black d'hide vambs", examine: 'Elite black dragonhide vambraces (+11 Ranged attack).', stackable: false, weightKg: 0.4, value: 4200, equipSlot: 'hands', metalTier: 'dhide_black', colorHex: METAL_TIER_COLORS.dhide_black, reqLevels: { ranged: 70 }, bonuses: { rangedAtk: 11, magicAtk: -10, stabDef: 8, slashDef: 7, crushDef: 9, magicDef: 8, rangedDef: 8 } });
addBonusItem({ id: 'black_dhide_chaps', name: "Black d'hide chaps", examine: 'Elite black dragonhide ranger chaps (+17 Ranged attack).', stackable: false, weightKg: 5.0, value: 6500, equipSlot: 'legs', metalTier: 'dhide_black', equipMeshId: 'armor_platelegs', colorHex: METAL_TIER_COLORS.dhide_black, reqLevels: { ranged: 70 }, bonuses: { rangedAtk: 17, magicAtk: -10, stabDef: 31, slashDef: 25, crushDef: 33, magicDef: 23, rangedDef: 31 } });
addBonusItem({ id: 'black_dhide_body', name: "Black d'hide body", examine: 'Elite black dragonhide body armour (+30 Ranged attack, +50 Magic defence!).', stackable: false, weightKg: 6.8, value: 13500, equipSlot: 'body', metalTier: 'dhide_black', equipMeshId: 'armor_chainbody', colorHex: METAL_TIER_COLORS.dhide_black, reqLevels: { ranged: 70, defence: 40 }, bonuses: { rangedAtk: 30, magicAtk: -15, stabDef: 55, slashDef: 47, crushDef: 60, magicDef: 50, rangedDef: 55 } });

// High-Tier Food (3 new — cooked `shark` already exists in shared/items.ts!)
addBonusItem({ id: 'raw_shark', name: 'Raw shark', examine: 'A huge raw shark. Cook at Level 80 Cooking for 20 HP food!', stackable: false, weightKg: 0.6, value: 500, colorHex: '#7A8C9A' });
addBonusItem({ id: 'raw_manta_ray', name: 'Raw manta ray', examine: 'A prized raw manta ray. Cook at Level 91 Cooking for 22 HP food!', stackable: false, weightKg: 0.6, value: 700, colorHex: '#54667E' });
addBonusItem({ id: 'manta_ray', name: 'Manta ray', examine: 'Sumptuous bossing delicacy — heals 22 Hitpoints!', stackable: false, weightKg: 0.5, value: 1100, colorHex: '#687C98', healAmount: 22 });

// Saradomin Brew (4..1) & Super Restore (4..1) (8 items)
addBonusItem({ id: 'saradomin_brew_1', name: 'Saradomin brew(1)', examine: '1 dose of golden Saradomin brew (heals +15% HP & boosts Defence +20%!).', stackable: false, weightKg: 0.2, value: 1500, colorHex: '#E8C638', potionEffect: { stat: 'defence', flatBoost: 2, pctBoost: 0.2, nextItemId: 'vial' } });
addBonusItem({ id: 'saradomin_brew_2', name: 'Saradomin brew(2)', examine: '2 doses of golden Saradomin brew.', stackable: false, weightKg: 0.3, value: 3000, colorHex: '#E8C638', potionEffect: { stat: 'defence', flatBoost: 2, pctBoost: 0.2, nextItemId: 'saradomin_brew_1' } });
addBonusItem({ id: 'saradomin_brew_3', name: 'Saradomin brew(3)', examine: '3 doses of golden Saradomin brew.', stackable: false, weightKg: 0.4, value: 4500, colorHex: '#E8C638', potionEffect: { stat: 'defence', flatBoost: 2, pctBoost: 0.2, nextItemId: 'saradomin_brew_2' } });
addBonusItem({ id: 'saradomin_brew_4', name: 'Saradomin brew(4)', examine: '4 doses of golden Saradomin brew (bossing essential!).', stackable: false, weightKg: 0.5, value: 6000, colorHex: '#E8C638', potionEffect: { stat: 'defence', flatBoost: 2, pctBoost: 0.2, nextItemId: 'saradomin_brew_3' } });

addBonusItem({ id: 'super_restore_1', name: 'Super restore(1)', examine: '1 dose of rose-pink Super Restore (restores drained stats & Prayer!).', stackable: false, weightKg: 0.2, value: 1800, colorHex: '#D84E7C', potionEffect: { stat: 'prayer', flatBoost: 8, pctBoost: 0.25, nextItemId: 'vial' } });
addBonusItem({ id: 'super_restore_2', name: 'Super restore(2)', examine: '2 doses of Super Restore.', stackable: false, weightKg: 0.3, value: 3600, colorHex: '#D84E7C', potionEffect: { stat: 'prayer', flatBoost: 8, pctBoost: 0.25, nextItemId: 'super_restore_1' } });
addBonusItem({ id: 'super_restore_3', name: 'Super restore(3)', examine: '3 doses of Super Restore.', stackable: false, weightKg: 0.4, value: 5400, colorHex: '#D84E7C', potionEffect: { stat: 'prayer', flatBoost: 8, pctBoost: 0.25, nextItemId: 'super_restore_2' } });
addBonusItem({ id: 'super_restore_4', name: 'Super restore(4)', examine: '4 doses of Super Restore (pairs perfectly with Saradomin brews!).', stackable: false, weightKg: 0.5, value: 7200, colorHex: '#D84E7C', potionEffect: { stat: 'prayer', flatBoost: 8, pctBoost: 0.25, nextItemId: 'super_restore_3' } });

// Herblore Herbs & Secondaries (7 items; vial, vial_of_water, eye_of_newt, limpwurt_root already exist)
addBonusItem({ id: 'guam_leaf', name: 'Guam leaf', examine: 'A fragrant green herb used in basic Attack potions.', stackable: false, weightKg: 0.05, value: 30, colorHex: '#469A3C' });
addBonusItem({ id: 'ranarr_weed', name: 'Ranarr weed', examine: 'A prized herb used with Snape grass to brew Prayer potions!', stackable: false, weightKg: 0.05, value: 3200, colorHex: '#2E8C46' });
addBonusItem({ id: 'snape_grass', name: 'Snape grass', examine: 'Crisp coastal herb secondary used to brew Prayer potions.', stackable: false, weightKg: 0.05, value: 450, colorHex: '#7CC654' });
addBonusItem({ id: 'irit_leaf', name: 'Irit leaf', examine: 'An aromatic herb used with Eye of newt to brew Super attack potions!', stackable: false, weightKg: 0.05, value: 1100, colorHex: '#52A84E' });
addBonusItem({ id: 'kwuarm', name: 'Kwuarm', examine: 'A potent red-veined herb used with Limpwurt root to brew Super strength potions!', stackable: false, weightKg: 0.05, value: 2100, colorHex: '#4A8E38' });
addBonusItem({ id: 'cadantine', name: 'Cadantine', examine: 'A sturdy mountain herb used with White berries to brew Super defence potions!', stackable: false, weightKg: 0.05, value: 1800, colorHex: '#3C7E52' });
addBonusItem({ id: 'white_berries', name: 'White berries', examine: 'Pearly white berries used to brew Super defence potions.', stackable: false, weightKg: 0.05, value: 650, colorHex: '#EEF2F6' });

// Giant Mole, KBD, Warriors' Guild & 3 Bonus Quest Items (11 items)
addBonusItem({ id: 'mole_claw', name: 'Mole claw', examine: 'A hefty Giant Mole claw. Wyson the Gardener in Falador Park trades these for treasure!', stackable: false, weightKg: 0.4, value: 6500, colorHex: '#C2B29A' });
addBonusItem({ id: 'mole_skin', name: 'Mole skin', examine: 'Thick velvety Giant Mole pelt. Wyson the Gardener in Falador Park loves these!', stackable: false, weightKg: 0.8, value: 4500, colorHex: '#7E7062' });
addBonusItem({ id: 'kbd_heads', name: 'Kbd heads', examine: 'A fearsome three-headed trophy claimed from the King Black Dragon!', stackable: false, tradeable: false, weightKg: 3.5, value: 50000, colorHex: '#2A2226' });
addBonusItem({ id: 'warrior_guild_token', name: 'Warrior guild token', examine: "Guild commendation tokens earned inside Burthorpe's Warriors' Guild.", stackable: true, noteable: false, tradeable: false, weightKg: 0, value: 5, colorHex: '#D8A836' });
addBonusItem({ id: 'dramen_branch', name: 'Dramen branch', examine: 'A pale living branch from the Dramen Tree. Use a Knife on it to carve a Dramen staff!', stackable: false, tradeable: false, weightKg: 0.5, value: 25, colorHex: '#E2D8C4' });
addBonusItem({
  id: 'dramen_staff',
  name: 'Dramen staff',
  examine: 'A magical carved fairy staff! Wield it to pass through the Lumbridge Swamp shed into Zanaris!',
  stackable: false,
  tradeable: false,
  weightKg: 1.5,
  value: 100,
  equipSlot: 'weapon',
  attackSpeed: 5,
  attackRange: 1,
  weaponStyle: 'staff',
  metalTier: 'wood',
  equipMeshId: 'wpn_staff',
  colorHex: '#E8DFCE',
  bonuses: { stabAtk: 7, slashAtk: -1, crushAtk: 10, magicAtk: 10, magicDef: 10, meleeStr: 12 },
});
addBonusItem({ id: 'raw_bear_meat', name: 'Raw bear meat', examine: 'A hefty cut of raw bear meat. Dip it in the Cauldron of Thunder for Druidic Ritual!', stackable: false, weightKg: 0.5, value: 15, colorHex: '#B6443A' });
addBonusItem({ id: 'raw_bear_meat_enchanted', name: 'Enchanted bear meat', examine: 'Raw bear meat crackling with arcane blue energy from the Cauldron of Thunder.', stackable: false, tradeable: false, weightKg: 0.5, value: 20, colorHex: '#528AE6' });
addBonusItem({ id: 'raw_beef_enchanted', name: 'Enchanted beef', examine: 'Raw beef crackling with arcane blue energy from the Cauldron of Thunder.', stackable: false, tradeable: false, weightKg: 0.4, value: 20, colorHex: '#528AE6' });
addBonusItem({ id: 'raw_chicken_enchanted', name: 'Enchanted chicken', examine: 'Raw chicken crackling with arcane blue energy from the Cauldron of Thunder.', stackable: false, tradeable: false, weightKg: 0.3, value: 20, colorHex: '#528AE6' });
addBonusItem({ id: 'raw_rat_meat_enchanted', name: 'Enchanted rat meat', examine: 'Raw rat meat crackling with arcane blue energy from the Cauldron of Thunder.', stackable: false, tradeable: false, weightKg: 0.3, value: 20, colorHex: '#528AE6' });

// Finalize numericIds strictly in 800..899 (zero collision with base 1..736!)
export const BONUS_EXPANSION_ITEMS: readonly ItemDef[] = RAW_BONUS_ITEMS.map((raw, idx) => ({
  ...raw,
  numericId: 800 + idx,
  metalTier: raw.metalTier ?? 'none',
  tradeable: raw.tradeable ?? true,
  noteable: raw.noteable ?? !raw.stackable,
  highAlch: Math.floor(raw.value * 0.6),
  lowAlch: Math.floor(raw.value * 0.4),
}));

// Patches to existing items in shared/items.ts so their 3D equipment meshes, tiers & authentic specs match Wave 4!
export interface BonusItemPatch {
  equipMeshId?: string;
  metalTier?: MetalTier;
  colorHex?: string;
  specialAttack?: SpecialAttackDef | undefined;
  bonuses?: Partial<ItemBonuses>;
}

export const BONUS_EXISTING_ITEM_PATCHES: Record<string, BonusItemPatch> = {
  dragon_dagger: {
    equipMeshId: 'wpn_dds',
    specialAttack: {
      id: 'puncture',
      name: 'Puncture',
      energyCost: 25,
      accuracyMult: 1.15,
      damageMult: 1.15,
      hits: 2,
    },
  },
  dragon_scimitar: {
    specialAttack: {
      id: 'sever',
      name: 'Sever',
      energyCost: 55,
      accuracyMult: 1.25,
      damageMult: 1.15,
      hits: 1,
      disablesProtectionPvp: true,
    },
  },
  magic_shortbow: {
    specialAttack: {
      id: 'snapshot',
      name: 'Snapshot',
      energyCost: 55,
      accuracyMult: 1.43,
      damageMult: 1.0,
      hits: 2,
    },
  },
  blue_dhide_body: { metalTier: 'dhide_blue', colorHex: METAL_TIER_COLORS.dhide_blue },
  blue_dhide_chaps: { metalTier: 'dhide_blue', colorHex: METAL_TIER_COLORS.dhide_blue },
  blue_dhide_vambs: { metalTier: 'dhide_blue', colorHex: METAL_TIER_COLORS.dhide_blue },
  red_dhide_body: { metalTier: 'dhide_red', colorHex: METAL_TIER_COLORS.dhide_red },
  red_dhide_chaps: { metalTier: 'dhide_red', colorHex: METAL_TIER_COLORS.dhide_red },
  red_dhide_vambs: { metalTier: 'dhide_red', colorHex: METAL_TIER_COLORS.dhide_red },
  // Ensure authentic F2P Rune Scimitar stays spec-free!
  rune_scimitar: { specialAttack: undefined },
};

// Authentic OSRS special-attack whitelist (never grants fake specs to F2P Bronze..Rune weapons!)
export const BONUS_AUTHENTIC_SPEC_WEAPONS: ReadonlySet<string> = new Set([
  'dragon_dagger',
  'dragon_dagger_p',
  'dragon_scimitar',
  'dragon_longsword',
  'dragon_battleaxe',
  'abyssal_whip',
  'granite_maul',
  'magic_shortbow',
]);

// ============================================================================
// 6. BONUS COOKING & CRAFTING RECIPES
// ============================================================================
export const BONUS_COOKING_RECIPES: readonly CookingRecipe[] = [
  { id: 'cook_shark', rawItemId: 'raw_shark', cookedItemId: 'shark', burntItemId: 'burnt_anchovies', reqLevel: 80, xp: 210, noBurnFire: 99, noBurnRange: 94 },
  { id: 'cook_manta_ray', rawItemId: 'raw_manta_ray', cookedItemId: 'manta_ray', burntItemId: 'burnt_anchovies', reqLevel: 91, xp: 216, noBurnFire: 99, noBurnRange: 99 },
  { id: 'cook_bear_meat', rawItemId: 'raw_bear_meat', cookedItemId: 'cooked_meat', burntItemId: 'burnt_meat', reqLevel: 1, xp: 30, noBurnFire: 34, noBurnRange: 31 },
];

export const BONUS_CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  { id: 'tan_blue_dhide', kind: 'tan', inputItemId: 'blue_dragonhide', outputItemId: 'blue_dragon_leather', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 0, coinCost: 20 },
  { id: 'tan_red_dhide', kind: 'tan', inputItemId: 'red_dragonhide', outputItemId: 'red_dragon_leather', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 0, coinCost: 20 },
  { id: 'tan_black_dhide', kind: 'tan', inputItemId: 'black_dragonhide', outputItemId: 'black_dragon_leather', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 0, coinCost: 20 },
  { id: 'craft_blue_dhide_vambs', kind: 'leather', inputItemId: 'blue_dragon_leather', outputItemId: 'blue_dhide_vambs', outputQty: 1, reqLevel: 66, skill: 'crafting', xp: 70 },
  { id: 'craft_blue_dhide_chaps', kind: 'leather', inputItemId: 'blue_dragon_leather', outputItemId: 'blue_dhide_chaps', outputQty: 1, reqLevel: 68, skill: 'crafting', xp: 140 },
  { id: 'craft_blue_dhide_body', kind: 'leather', inputItemId: 'blue_dragon_leather', outputItemId: 'blue_dhide_body', outputQty: 1, reqLevel: 71, skill: 'crafting', xp: 210 },
  { id: 'craft_red_dhide_vambs', kind: 'leather', inputItemId: 'red_dragon_leather', outputItemId: 'red_dhide_vambs', outputQty: 1, reqLevel: 73, skill: 'crafting', xp: 78 },
  { id: 'craft_red_dhide_chaps', kind: 'leather', inputItemId: 'red_dragon_leather', outputItemId: 'red_dhide_chaps', outputQty: 1, reqLevel: 75, skill: 'crafting', xp: 156 },
  { id: 'craft_red_dhide_body', kind: 'leather', inputItemId: 'red_dragon_leather', outputItemId: 'red_dhide_body', outputQty: 1, reqLevel: 77, skill: 'crafting', xp: 234 },
  { id: 'craft_black_dhide_vambs', kind: 'leather', inputItemId: 'black_dragon_leather', outputItemId: 'black_dhide_vambs', outputQty: 1, reqLevel: 79, skill: 'crafting', xp: 86 },
  { id: 'craft_black_dhide_chaps', kind: 'leather', inputItemId: 'black_dragon_leather', outputItemId: 'black_dhide_chaps', outputQty: 1, reqLevel: 82, skill: 'crafting', xp: 172 },
  { id: 'craft_black_dhide_body', kind: 'leather', inputItemId: 'black_dragon_leather', outputItemId: 'black_dhide_body', outputQty: 1, reqLevel: 84, skill: 'crafting', xp: 258 },
];

// ============================================================================
// 7. THREE ICONIC BONUS SHOPS (57 -> 60 TOTAL SHOPS, 100% FREE!)
// ============================================================================
export const BONUS_SHOPS: Record<string, ShopDef> = {
  zanaris_dragon_market: {
    id: 'zanaris_dragon_market',
    name: 'Zanaris Fairy Dragon Market',
    isGeneralStore: false,
    stock: [
      { itemId: 'dragon_longsword', qty: 5 },
      { itemId: 'dragon_dagger_p', qty: 10 },
      { itemId: 'dragon_dagger', qty: 10 },
      { itemId: 'dragon_battleaxe', qty: 3 },
      { itemId: 'dragon_scimitar', qty: 5 },
      { itemId: 'dragon_mace', qty: 5 },
      { itemId: 'dragon_2h_sword', qty: 2 },
      { itemId: 'dragon_med_helm', qty: 3 },
      { itemId: 'dragon_platelegs', qty: 2 },
      { itemId: 'dragon_plateskirt', qty: 2 },
      { itemId: 'dragon_sq_shield', qty: 2 },
      { itemId: 'dragon_pickaxe', qty: 3 },
      { itemId: 'obsidian_cape', qty: 5 },
      { itemId: 'amulet_of_fury', qty: 2 },
      { itemId: 'magic_shortbow', qty: 5 },
      { itemId: 'rune_crossbow', qty: 5 },
      { itemId: 'diamond_bolts_e', qty: 500 },
      { itemId: 'bolt_rack', qty: 500 },
      { itemId: 'ancient_staff', qty: 3 },
      { itemId: 'ibans_staff', qty: 3 },
    ],
  },
  warriors_guild_food: {
    id: 'warriors_guild_food',
    name: "Lidio's Warriors' Guild Supplies",
    isGeneralStore: false,
    stock: [
      { itemId: 'shark', qty: 50 },
      { itemId: 'manta_ray', qty: 20 },
      { itemId: 'swordfish', qty: 50 },
      { itemId: 'super_attack_4', qty: 25 },
      { itemId: 'super_strength_4', qty: 25 },
      { itemId: 'super_defence_4', qty: 25 },
      { itemId: 'prayer_potion_4', qty: 25 },
      { itemId: 'saradomin_brew_4', qty: 15 },
      { itemId: 'super_restore_4', qty: 15 },
      { itemId: 'antifire_potion_4', qty: 15 },
      { itemId: 'granite_maul', qty: 3 },
    ],
  },
  taverley_herblore_shop: {
    id: 'taverley_herblore_shop',
    name: "Jatix's Taverley Herblore Shop",
    isGeneralStore: false,
    stock: [
      { itemId: 'vial', qty: 200 },
      { itemId: 'vial_of_water', qty: 200 },
      { itemId: 'eye_of_newt', qty: 200 },
      { itemId: 'guam_leaf', qty: 50 },
      { itemId: 'ranarr_weed', qty: 30 },
      { itemId: 'snape_grass', qty: 50 },
      { itemId: 'irit_leaf', qty: 40 },
      { itemId: 'kwuarm', qty: 30 },
      { itemId: 'limpwurt_root', qty: 50 },
      { itemId: 'cadantine', qty: 30 },
      { itemId: 'white_berries', qty: 50 },
      { itemId: 'chocolate_dust', qty: 50 },
      { itemId: 'prayer_potion_4', qty: 20 },
      { itemId: 'super_attack_4', qty: 15 },
      { itemId: 'super_strength_4', qty: 15 },
      { itemId: 'super_defence_4', qty: 15 },
      { itemId: 'saradomin_brew_4', qty: 10 },
      { itemId: 'super_restore_4', qty: 10 },
      { itemId: 'antifire_potion_4', qty: 20 },
    ],
  },
};

export const BONUS_SHOP_KEEPER_TO_SHOP_ID: Record<string, string> = {
  fairy_shopkeeper: 'zanaris_dragon_market',
  lidio: 'warriors_guild_food',
  jatix: 'taverley_herblore_shop',
};

// ============================================================================
// 8. BONUS NPC ARCHETYPES (21 NEW -> 250 TOTAL, STRICTLY UINT8-SAFE <= 255!)
// ============================================================================
export const BARROWS_BROTHERS = [
  'dharok',
  'ahrim',
  'karil',
  'verac',
  'torag',
  'guthan',
] as const;

export type BarrowsBrotherId = (typeof BARROWS_BROTHERS)[number];

type RawBonusNpc = Omit<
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

const RAW_BONUS_NPCS: RawBonusNpc[] = [
  // --- Iconic Bosses & Dungeon Monsters (12) ---
  {
    typeId: 'king_black_dragon',
    name: 'King Black Dragon',
    examine: 'The fearsome three-headed tyrant of the deep Wilderness!',
    modelId: 'king_black_dragon',
    scale: 1.25,
    combatLevel: 276,
    maxHp: 240,
    size: 2,
    attack: 240,
    strength: 240,
    defence: 240,
    magic: 240,
    ranged: 1,
    stabDef: 70,
    slashDef: 90,
    crushDef: 90,
    magicDef: 80,
    rangedDef: 70,
    maxHit: 25,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 10,
    wanderRadius: 5,
    respawnTicks: 25,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'dragon_bones', minQty: 1, maxQty: 1 },
      { itemId: 'black_dragonhide', minQty: 2, maxQty: 2 },
    ],
    rareDrops: [
      { itemId: 'draconic_visage', minQty: 1, maxQty: 1, weight: 1 }, // Exact 1/256 prestige drop
      { itemId: 'dragon_pickaxe', minQty: 1, maxQty: 1, weight: 2 }, // 1/128
      { itemId: 'dragon_full_helm', minQty: 1, maxQty: 1, weight: 2 }, // 1/128
      { itemId: 'dragon_chainbody', minQty: 1, maxQty: 1, weight: 2 }, // 1/128
      { itemId: 'dragon_med_helm', minQty: 1, maxQty: 1, weight: 4 }, // 1/64
      { itemId: 'kbd_heads', minQty: 1, maxQty: 1, weight: 4 }, // 1/64
      { itemId: 'amulet_of_glory', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'ring_of_wealth', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'lava_battlestaff', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'red_dragonhide', minQty: 2, maxQty: 2, weight: 14 },
      { itemId: 'raw_shark', minQty: 4, maxQty: 6, weight: 20 },
      { itemId: 'raw_manta_ray', minQty: 2, maxQty: 4, weight: 12 },
      { itemId: 'rune_crossbow', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'diamond_bolts_e', minQty: 25, maxQty: 60, weight: 45 },
      { itemId: 'shark', minQty: 4, maxQty: 6, weight: 56 },
      { itemId: 'rune_longsword', minQty: 1, maxQty: 1, weight: 42 },
      { itemId: 'coins', minQty: 5000, maxQty: 15000, weight: 80 },
    ],
  },
  {
    typeId: 'giant_mole',
    name: 'Giant Mole',
    examine: 'A gargantuan pink-nosed mole burrowing beneath Falador Park!',
    modelId: 'giant_mole',
    scale: 1.2,
    combatLevel: 230,
    maxHp: 200,
    size: 2,
    attack: 200,
    strength: 200,
    defence: 200,
    magic: 1,
    ranged: 1,
    stabDef: 60,
    slashDef: 80,
    crushDef: 100,
    magicDef: 80,
    rangedDef: 60,
    maxHit: 21,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: false,
    aggroRadius: 0,
    wanderRadius: 6,
    respawnTicks: 22,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'big_bones', minQty: 1, maxQty: 1 },
      { itemId: 'mole_claw', minQty: 1, maxQty: 1 },
      { itemId: 'mole_skin', minQty: 1, maxQty: 3 },
    ],
    rareDrops: [
      { itemId: 'dragon_med_helm', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'berserker_ring', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'archers_ring', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'seers_ring', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'amulet_of_glory', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'ring_of_wealth', minQty: 1, maxQty: 1, weight: 3 },
      { itemId: 'mud_battlestaff', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'mole_slippers', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'rune_battleaxe', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'shark', minQty: 4, maxQty: 6, weight: 16 },
      { itemId: 'prayer_potion_4', minQty: 2, maxQty: 3, weight: 14 },
      { itemId: 'yew_logs', minQty: 20, maxQty: 40, weight: 14 },
      { itemId: 'coins', minQty: 3000, maxQty: 10000, weight: 18 },
    ],
  },
  {
    typeId: 'cyclops',
    name: 'Cyclops',
    examine: "A hulking one-eyed giant of the Warriors' Guild — drops Bronze through Dragon Defenders!",
    modelId: 'cyclops',
    combatLevel: 76,
    maxHp: 75,
    size: 2,
    attack: 65,
    strength: 65,
    defence: 65,
    magic: 1,
    ranged: 1,
    stabDef: 0,
    slashDef: 0,
    crushDef: 0,
    magicDef: -10,
    rangedDef: 0,
    maxHit: 8,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: false,
    aggroRadius: 0,
    wanderRadius: 4,
    respawnTicks: 25,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'big_bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'black_kiteshield', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'mithril_longsword', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'adamant_2h_sword', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'rune_med_helm', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'super_strength_4', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'warrior_guild_token', minQty: 10, maxQty: 25, weight: 20 },
      { itemId: 'coins', minQty: 120, maxQty: 450, weight: 25 },
    ],
  },
  {
    typeId: 'blue_dragon',
    name: 'Blue dragon',
    examine: 'A sapphire-scaled dragon lurking inside Taverley Dungeon. Bring an Anti-dragon shield!',
    modelId: 'blue_dragon',
    combatLevel: 111,
    maxHp: 105,
    size: 2,
    attack: 95,
    strength: 95,
    defence: 95,
    magic: 1,
    ranged: 1,
    stabDef: 50,
    slashDef: 70,
    crushDef: 70,
    magicDef: 60,
    rangedDef: 50,
    maxHit: 10,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    aggroRadius: 5,
    wanderRadius: 4,
    respawnTicks: 35,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [
      { itemId: 'dragon_bones', minQty: 1, maxQty: 1 },
      { itemId: 'blue_dragonhide', minQty: 1, maxQty: 1 },
    ],
    rareDrops: [
      { itemId: 'rune_dagger', minQty: 1, maxQty: 1, weight: 12 },
      { itemId: 'adamant_full_helm', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'nature_rune', minQty: 15, maxQty: 30, weight: 15 },
      { itemId: 'law_rune', minQty: 5, maxQty: 12, weight: 12 },
      { itemId: 'ranarr_weed', minQty: 1, maxQty: 1, weight: 10 },
      { itemId: 'raw_shark', minQty: 1, maxQty: 2, weight: 8 },
      { itemId: 'dragon_med_helm', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'coins', minQty: 450, maxQty: 1500, weight: 20 },
    ],
  },
  {
    typeId: 'hellhound',
    name: 'Hellhound',
    examine: 'A snarling fiery hound from the depths of Taverley Dungeon.',
    modelId: 'hellhound',
    combatLevel: 122,
    maxHp: 116,
    size: 2,
    attack: 105,
    strength: 104,
    defence: 102,
    magic: 1,
    ranged: 1,
    stabDef: 0,
    slashDef: 0,
    crushDef: 0,
    magicDef: 0,
    rangedDef: 0,
    maxHit: 11,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    aggroRadius: 5,
    wanderRadius: 4,
    respawnTicks: 30,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'dragon_boots', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'obsidian_cape', minQty: 1, maxQty: 1, weight: 5 },
      { itemId: 'berserker_ring', minQty: 1, maxQty: 1, weight: 4 },
      { itemId: 'clue_scroll_beginner', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'fire_rune', minQty: 40, maxQty: 90, weight: 18 },
      { itemId: 'coins', minQty: 400, maxQty: 1200, weight: 22 },
    ],
  },
  {
    typeId: 'black_demon',
    name: 'Black demon',
    examine: 'A towering obsidian-horned demon radiating Abyssal menace.',
    modelId: 'lesser_demon',
    scale: 1.32,
    combatLevel: 172,
    maxHp: 157,
    size: 2,
    attack: 145,
    strength: 148,
    defence: 152,
    magic: 1,
    ranged: 1,
    stabDef: 0,
    slashDef: 0,
    crushDef: 0,
    magicDef: -10,
    rangedDef: 0,
    maxHit: 16,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    aggroRadius: 6,
    wanderRadius: 4,
    respawnTicks: 35,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'ashes', minQty: 1, maxQty: 1 }],
    rareDrops: [
      { itemId: 'dragon_med_helm', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'mystic_hat_dark', minQty: 1, maxQty: 1, weight: 2 },
      { itemId: 'mystic_robe_top_dark', minQty: 1, maxQty: 1, weight: 1 },
      { itemId: 'mystic_robe_bottom_dark', minQty: 1, maxQty: 1, weight: 1 },
      { itemId: 'black_2h_sword', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'black_axe', minQty: 1, maxQty: 1, weight: 8 },
      { itemId: 'black_warhammer', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'black_sq_shield', minQty: 1, maxQty: 1, weight: 6 },
      { itemId: 'rune_chainbody', minQty: 1, maxQty: 1, weight: 14 },
      { itemId: 'rune_med_helm', minQty: 1, maxQty: 1, weight: 18 },
      { itemId: 'shark', minQty: 2, maxQty: 3, weight: 24 },
      { itemId: 'death_rune', minQty: 15, maxQty: 35, weight: 28 },
      { itemId: 'coins', minQty: 800, maxQty: 2600, weight: 42 },
    ],
  },
  // --- All 6 Iconic Barrows Brothers (6) ---
  {
    typeId: 'dharok',
    name: 'Dharok the Wretched',
    examine: 'A spectral Barrows brother wielding a devastating greataxe — beware as his HP drops!',
    modelId: 'barrows_brother',
    scale: 1.08,
    combatLevel: 115,
    maxHp: 100,
    size: 1,
    attack: 100,
    strength: 100,
    defence: 100,
    magic: 1,
    ranged: 1,
    stabDef: 80,
    slashDef: 80,
    crushDef: 80,
    magicDef: -10,
    rangedDef: 80,
    maxHit: 29,
    attackSpeed: 6,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'coins', minQty: 500, maxQty: 1500, weight: 20 }],
  },
  {
    typeId: 'ahrim',
    name: 'Ahrim the Blighted',
    examine: 'A spectral Barrows mage hurling blighted arcane spells.',
    modelId: 'barrows_brother',
    combatLevel: 98,
    maxHp: 100,
    size: 1,
    attack: 1,
    strength: 1,
    defence: 100,
    magic: 100,
    ranged: 1,
    stabDef: 45,
    slashDef: 45,
    crushDef: 45,
    magicDef: 60,
    rangedDef: 25,
    maxHit: 22,
    attackSpeed: 5,
    attackStyle: 'magic',
    attackRange: 7,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'death_rune', minQty: 10, maxQty: 25, weight: 20 }],
  },
  {
    typeId: 'karil',
    name: 'Karil the Tainted',
    examine: 'A spectral Barrows marksman firing rapid cursed bolts.',
    modelId: 'barrows_brother',
    combatLevel: 98,
    maxHp: 100,
    size: 1,
    attack: 1,
    strength: 1,
    defence: 100,
    magic: 1,
    ranged: 100,
    stabDef: 55,
    slashDef: 55,
    crushDef: 55,
    magicDef: 40,
    rangedDef: 75,
    maxHit: 20,
    attackSpeed: 4,
    attackStyle: 'ranged',
    attackRange: 7,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'bolt_rack', minQty: 15, maxQty: 40, weight: 20 }],
  },
  {
    typeId: 'verac',
    name: 'Verac the Defiled',
    examine: 'A spectral Barrows warrior whose flail can strike straight through Protection Prayers!',
    modelId: 'barrows_brother',
    combatLevel: 115,
    maxHp: 100,
    size: 1,
    attack: 100,
    strength: 100,
    defence: 100,
    magic: 1,
    ranged: 1,
    stabDef: 75,
    slashDef: 75,
    crushDef: 75,
    magicDef: -10,
    rangedDef: 75,
    maxHit: 23,
    attackSpeed: 5,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'coins', minQty: 500, maxQty: 1500, weight: 20 }],
  },
  {
    typeId: 'torag',
    name: 'Torag the Corrupted',
    examine: 'A heavily armoured Barrows brother swinging twin warhammers.',
    modelId: 'barrows_brother',
    combatLevel: 115,
    maxHp: 100,
    size: 1,
    attack: 100,
    strength: 100,
    defence: 110,
    magic: 1,
    ranged: 1,
    stabDef: 95,
    slashDef: 95,
    crushDef: 95,
    magicDef: -10,
    rangedDef: 95,
    maxHit: 23,
    attackSpeed: 5,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'coins', minQty: 500, maxQty: 1500, weight: 20 }],
  },
  {
    typeId: 'guthan',
    name: 'Guthan the Infested',
    examine: 'A spectral Barrows warrior whose spear leeches vitality from his foes.',
    modelId: 'barrows_brother',
    combatLevel: 115,
    maxHp: 100,
    size: 1,
    attack: 100,
    strength: 100,
    defence: 100,
    magic: 1,
    ranged: 1,
    stabDef: 80,
    slashDef: 80,
    crushDef: 80,
    magicDef: -10,
    rangedDef: 80,
    maxHit: 24,
    attackSpeed: 5,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 6,
    wanderRadius: 3,
    respawnTicks: 30,
    undead: true,
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'bones', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'coins', minQty: 500, maxQty: 1500, weight: 20 }],
  },

  // --- Bonus Quest Cast, Tree Spirit & 3 Bonus Shopkeepers (9) ---
  {
    typeId: 'kaqemeex',
    name: 'Kaqemeex',
    examine: 'Chief druid of Guthix presiding over the Taverley Stone Circle.',
    modelId: 'monk',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 2,
    actions: ['Talk-to', 'Examine'],
    dialogueId: 'kaqemeex',
  },
  {
    typeId: 'sanfew',
    name: 'Sanfew',
    examine: 'Wise Taverley druid preparing the sacred Druidic Ritual.',
    modelId: 'monk',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 2,
    actions: ['Talk-to', 'Examine'],
    dialogueId: 'sanfew',
  },
  {
    typeId: 'shamus',
    name: 'Shamus',
    examine: 'A cheeky leprechaun who knows the secret path to the Lost City of Zanaris!',
    modelId: 'dwarf',
    scale: 0.68,
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 2,
    actions: ['Talk-to', 'Examine'],
    dialogueId: 'shamus',
  },
  {
    typeId: 'tree_spirit',
    name: 'Tree spirit',
    examine: 'The fierce arboreal guardian of the sacred Dramen Tree!',
    modelId: 'moss_giant',
    scale: 0.95,
    combatLevel: 101,
    maxHp: 85,
    size: 2,
    attack: 80,
    strength: 80,
    defence: 75,
    magic: 1,
    ranged: 1,
    stabDef: 10,
    slashDef: 10,
    crushDef: 10,
    magicDef: -10,
    rangedDef: 10,
    maxHit: 11,
    attackSpeed: 4,
    attackStyle: 'melee',
    attackRange: 1,
    aggressive: true,
    alwaysAggressive: true,
    aggroRadius: 8,
    wanderRadius: 3,
    respawnTicks: 40,
    questBossId: 'lost_city',
    actions: ['Attack', 'Examine'],
    guaranteedDrops: [{ itemId: 'dramen_branch', minQty: 1, maxQty: 1 }],
    rareDrops: [{ itemId: 'nature_rune', minQty: 10, maxQty: 25, weight: 20 }],
  },
  {
    typeId: 'kamfreena',
    name: 'Kamfreena',
    examine: "Guardian of the Warriors' Guild Cyclops Arena — awards Bronze through Dragon Defenders!",
    modelId: 'white_knight',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    actions: ['Talk-to', 'Examine'],
    dialogueId: 'kamfreena',
  },
  {
    typeId: 'fairy_shopkeeper',
    name: 'Fairy shopkeeper',
    examine: 'Runs the gleaming Zanaris Dragon Market — sells Dragon weapons & endgame gear!',
    modelId: 'woman',
    scale: 0.92,
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    shopId: 'zanaris_dragon_market',
    actions: ['Talk-to', 'Trade', 'Examine'],
    dialogueId: 'fairy_shopkeeper',
  },
  {
    typeId: 'jatix',
    name: 'Jatix',
    examine: "Owner of Jatix's Herblore Shop in Taverley.",
    modelId: 'shopkeeper',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    shopId: 'taverley_herblore_shop',
    actions: ['Trade', 'Talk-to', 'Examine'],
    dialogueId: 'jatix',
  },
  {
    typeId: 'lidio',
    name: 'Lidio',
    examine: "Proprietor of the Warriors' Guild Food & Combat Supplies shop.",
    modelId: 'shopkeeper',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 1,
    shopId: 'warriors_guild_food',
    actions: ['Trade', 'Talk-to', 'Examine'],
    dialogueId: 'lidio',
  },
  {
    typeId: 'warrior_adventurer',
    name: 'Warrior',
    examine: 'An adventurer camped in Lumbridge Swamp searching for the fabled Lost City of Zanaris.',
    modelId: 'guard',
    combatLevel: 0,
    maxHp: 10,
    size: 1,
    wanderRadius: 2,
    actions: ['Talk-to', 'Examine'],
    dialogueId: 'warrior_adventurer',
  },
];

export const BONUS_NPC_ARCHETYPES: readonly NpcArchetype[] = RAW_BONUS_NPCS.map((raw, idx) => ({
  ...raw,
  typeIndex: 229 + idx, // Dense Uint8-safe indices 229..249 (<= 255!)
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

// Patches to existing NPCs so Druidic Ritual raw_bear_meat & Taverley/Edgeville Chaos Druid herbs drop naturally!
const BONUS_EXISTING_NPC_EXTRA_GUARANTEED: Record<
  string,
  { itemId: string; minQty: number; maxQty: number }[]
> = {
  bear: [{ itemId: 'raw_bear_meat', minQty: 1, maxQty: 1 }],
};

const BONUS_EXISTING_NPC_EXTRA_RARE: Record<string, DropEntry[]> = {
  chaos_druid: [
    { itemId: 'guam_leaf', minQty: 1, maxQty: 1, weight: 16 },
    { itemId: 'ranarr_weed', minQty: 1, maxQty: 1, weight: 10 },
    { itemId: 'irit_leaf', minQty: 1, maxQty: 1, weight: 10 },
    { itemId: 'kwuarm', minQty: 1, maxQty: 1, weight: 8 },
    { itemId: 'cadantine', minQty: 1, maxQty: 1, weight: 7 },
    { itemId: 'vial_of_water', minQty: 1, maxQty: 1, weight: 10 },
  ],
};

// ============================================================================
// 9. CLEAN 1-CALL REGISTRATION FUNCTIONS FOR shared/items.ts & shared/npcs.ts
// ============================================================================
export function registerBonusItemExpansion(
  itemsById: Record<string, ItemDef>,
  itemsByNumericId?: Map<number, ItemDef> | Record<number, ItemDef>
): number {
  let added = 0;
  for (const item of BONUS_EXPANSION_ITEMS) {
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
  for (const [id, patch] of Object.entries(BONUS_EXISTING_ITEM_PATCHES)) {
    const target = itemsById[id];
    if (!target) continue;
    if (patch.equipMeshId !== undefined) target.equipMeshId = patch.equipMeshId;
    if (patch.metalTier !== undefined) target.metalTier = patch.metalTier;
    if (patch.colorHex !== undefined) target.colorHex = patch.colorHex;
    if ('specialAttack' in patch) target.specialAttack = patch.specialAttack;
    if (patch.bonuses) target.bonuses = { ...(target.bonuses ?? {}), ...patch.bonuses };
  }
  return added;
}

export function registerBonusShopExpansion(
  shops: Record<string, ShopDef>,
  shopKeeperToShopId?: Record<string, string>
): number {
  let added = 0;
  for (const [id, def] of Object.entries(BONUS_SHOPS)) {
    if (!shops[id]) {
      shops[id] = def;
      added++;
    }
  }
  if (shopKeeperToShopId) {
    for (const [keeper, shopId] of Object.entries(BONUS_SHOP_KEEPER_TO_SHOP_ID)) {
      if (!shopKeeperToShopId[keeper]) {
        shopKeeperToShopId[keeper] = shopId;
      }
    }
  }
  return added;
}

export function registerBonusNpcExpansion(
  npcByType: Record<string, NpcArchetype>,
  npcArchetypes?: NpcArchetype[]
): number {
  let added = 0;
  for (const arch of BONUS_NPC_ARCHETYPES) {
    if (!npcByType[arch.typeId]) {
      const nextIndex = npcArchetypes ? npcArchetypes.length : arch.typeIndex;
      const cloned: NpcArchetype = { ...arch, typeIndex: nextIndex };
      npcByType[cloned.typeId] = cloned;
      if (npcArchetypes) {
        npcArchetypes.push(cloned);
      }
      added++;
    }
  }
  for (const [typeId, extraGuaranteed] of Object.entries(BONUS_EXISTING_NPC_EXTRA_GUARANTEED)) {
    const existing = npcByType[typeId];
    if (!existing) continue;
    const current = existing.guaranteedDrops ?? [];
    for (const drop of extraGuaranteed) {
      if (!current.some((d) => d.itemId === drop.itemId)) {
        current.push(drop);
      }
    }
    existing.guaranteedDrops = current;
  }
  for (const [typeId, extraRare] of Object.entries(BONUS_EXISTING_NPC_EXTRA_RARE)) {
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

export interface BonusExpansionTargets {
  itemsById?: Record<string, ItemDef>;
  itemsByNumericId?: Map<number, ItemDef> | Record<number, ItemDef>;
  shops?: Record<string, ShopDef>;
  shopKeeperToShopId?: Record<string, string>;
  npcByType?: Record<string, NpcArchetype>;
  npcArchetypes?: NpcArchetype[];
}

/**
 * Unified 1-call registry helper: wires bonus items, shops, and/or NPCs cleanly with zero duplicate IDs.
 */
export function registerBonusExpansion(targets: BonusExpansionTargets): {
  itemsAdded: number;
  shopsAdded: number;
  npcsAdded: number;
} {
  const itemsAdded = targets.itemsById
    ? registerBonusItemExpansion(targets.itemsById, targets.itemsByNumericId)
    : 0;
  const shopsAdded = targets.shops
    ? registerBonusShopExpansion(targets.shops, targets.shopKeeperToShopId)
    : 0;
  const npcsAdded = targets.npcByType
    ? registerBonusNpcExpansion(targets.npcByType, targets.npcArchetypes)
    : 0;
  return { itemsAdded, shopsAdded, npcsAdded };
}

export type { EquipmentSlot, WeaponStyle };
