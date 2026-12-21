// Authentic 2007 OSRS Item Catalog (712 F2P items), Recipes (Cooking, Smelting, Smithing, Crafting, Fletching),
// Gathering Tables (Woodcutting, Mining, Fishing), 6 Runecrafting Altars, Beginner Clues & 57 NPC Shop Tables.

import { EquipmentSlot, METAL_TIER_COLORS, MetalTier, WeaponStyle } from './types.js';
import { SkillId } from './skills.js';
import {
  F2P_ALL_6_RUNECRAFT_ALTARS,
  F2P_AUTHENTIC_BEGINNER_CLUE_REWARDS,
  F2P_CORRECTED_BRONZE_SMITHING_LEVELS,
  F2P_EXTRA_COOKING_RECIPES,
  F2P_EXTRA_CRAFTING_RECIPES,
  F2P_EXTRA_FISHING_METHODS,
  F2P_EXTRA_MINING_ROCKS,
  F2P_EXTRA_SMELTING_RECIPES,
  F2P_EXTRA_SMITHING_RECIPES,
  F2P_EXTRA_WOODCUTTING_TREES,
  REBALANCED_SMITHING_LEVELS,
  registerF2pItemExpansion,
} from './items_f2p_expansion.js';
import { registerF2pShopExpansion } from './shops_f2p_expansion.js';
import {
  BONUS_COOKING_RECIPES,
  BONUS_CRAFTING_RECIPES,
  registerBonusItemExpansion,
  registerBonusShopExpansion,
} from './bonus_expansion.js';
import {
  WAVE6_FLETCHING_RECIPES,
  registerWave6ItemExpansion,
  registerWave6ShopExpansion,
} from './wave6_endgame.js';

export { METAL_TIER_COLORS };

export interface ItemBonuses {
  stabAtk: number;
  slashAtk: number;
  crushAtk: number;
  magicAtk: number;
  rangedAtk: number;
  stabDef: number;
  slashDef: number;
  crushDef: number;
  magicDef: number;
  rangedDef: number;
  meleeStr: number;
  rangedStr: number;
  magicDmgPct: number;
  prayer: number;
}

export const EMPTY_BONUSES: ItemBonuses = {
  stabAtk: 0,
  slashAtk: 0,
  crushAtk: 0,
  magicAtk: 0,
  rangedAtk: 0,
  stabDef: 0,
  slashDef: 0,
  crushDef: 0,
  magicDef: 0,
  rangedDef: 0,
  meleeStr: 0,
  rangedStr: 0,
  magicDmgPct: 0,
  prayer: 0,
};

export interface PotionEffect {
  stat?: 'attack' | 'strength' | 'defence' | 'prayer' | 'run_energy';
  flatBoost?: number;
  pctBoost?: number;
  energyRestore?: number;
  nextItemId: string; // e.g., potion_3 -> potion_2 -> potion_1 -> vial
}

export interface SpecialAttackDef {
  id:
    | 'puncture'
    | 'sever'
    | 'iron_cleave'
    | 'cleave'
    | 'rampage'
    | 'energy_drain'
    | 'quick_smash'
    | 'snapshot'
    | 'the_judgement'
    | 'warstrike'
    | 'healing_blade'
    | 'ice_cleave'
    | 'slice_and_dice'
    | 'descent_of_darkness';
  name: string;
  energyCost: number;
  accuracyMult: number;
  damageMult: number;
  hits: 1 | 2;
  clawFourHit?: boolean;
  disablesProtectionPvp?: boolean;
  boostStrPct?: number;
  drainRunPct?: number;
  instantHit?: boolean;
  healsPct?: number;
  drainsDef?: boolean;
  freezesTicks?: number;
}

export interface ItemDef {
  id: string;
  numericId: number;
  name: string;
  examine: string;
  stackable: boolean;
  noteable: boolean;
  tradeable: boolean;
  weightKg: number;
  value: number;
  highAlch: number;
  lowAlch: number;
  equipSlot?: EquipmentSlot;
  twoHanded?: boolean;
  attackSpeed?: number; // in 600ms ticks
  attackRange?: number; // in tiles
  weaponStyle?: WeaponStyle;
  metalTier: MetalTier;
  equipMeshId?: string; // Matches equipment_pack.glb node name
  colorHex?: string; // sRGB tint for 3D equipment rendering
  bonuses?: Partial<ItemBonuses>;
  reqLevels?: Partial<Record<SkillId, number>>;
  healAmount?: number;
  edibleNextItemId?: string; // multi-bite food (Cake -> 2/3 Cake -> Slice)
  edibleBoost?: { skill: SkillId; amount: number }; // e.g., Cup of Tea +3 Attack
  potionEffect?: PotionEffect;
  specialAttack?: SpecialAttackDef;
  infiniteRune?: string;
  buryXp?: number;
  firemakingLevel?: number;
  firemakingXp?: number;
  axeTier?: { wcLevel: number; mult: number };
  pickaxeTier?: { miningLevel: number; cycleTicks: number };
}

type RawItemSpec = Omit<ItemDef, 'numericId' | 'highAlch' | 'lowAlch' | 'metalTier' | 'tradeable' | 'noteable'> & {
  metalTier?: MetalTier;
  tradeable?: boolean;
  noteable?: boolean;
};

const RAW_ITEMS: RawItemSpec[] = [];

function addItem(spec: RawItemSpec): void {
  RAW_ITEMS.push(spec);
}

// ============================================================================
// 1. CURRENCY, BONES, TOOLS, RESOURCES & MISC
// ============================================================================
addItem({ id: 'coins', name: 'Coins', examine: 'Lovely money!', stackable: true, noteable: false, weightKg: 0, value: 1, colorHex: '#D9A426' });
addItem({ id: 'bones', name: 'Bones', examine: 'Bones are for burying!', stackable: false, weightKg: 0.5, value: 25, buryXp: 4.5, colorHex: '#DDD7C5' });
addItem({ id: 'big_bones', name: 'Big bones', examine: 'These are very large bones.', stackable: false, weightKg: 0.8, value: 320, buryXp: 15.0, colorHex: '#E6E0CE' });
addItem({ id: 'dragon_bones', name: 'Dragon bones', examine: 'Ancient draconic bones radiating prayer energy.', stackable: false, weightKg: 1.0, value: 2400, buryXp: 72.0, colorHex: '#F0EAD8' });
addItem({ id: 'ashes', name: 'Ashes', examine: 'A heap of grey ashes.', stackable: false, weightKg: 0.2, value: 2, colorHex: '#7A7874' });
addItem({ id: 'birds_nest', name: "Bird's nest", examine: 'A nest fallen from a tree. Search it!', stackable: false, weightKg: 0.1, value: 150, colorHex: '#6E5030' });
addItem({ id: 'mark_of_grace', name: 'Mark of grace', examine: 'Earned by completing rooftop agility courses.', stackable: true, noteable: false, weightKg: 0, value: 500, colorHex: '#E3B430' });
addItem({ id: 'feather', name: 'Feather', examine: 'Used for fly fishing and fletching arrows.', stackable: true, noteable: false, weightKg: 0, value: 2, colorHex: '#F0EDE4' });
addItem({ id: 'fishing_bait', name: 'Fishing bait', examine: 'Worms for rod fishing.', stackable: true, noteable: false, weightKg: 0, value: 3, colorHex: '#B87670' });
addItem({ id: 'vial', name: 'Vial', examine: 'An empty glass vial.', stackable: false, weightKg: 0.1, value: 2, colorHex: '#A6C8D6' });
addItem({ id: 'silk', name: 'Silk', examine: 'Fine smooth silk.', stackable: false, weightKg: 0.2, value: 60, colorHex: '#E8E4DA' });
addItem({ id: 'limpwurt_root', name: 'Limpwurt root', examine: 'The root of a limpwurt plant.', stackable: false, weightKg: 0.1, value: 450, colorHex: '#7A9638' });

// Classic Tools & Supplies
addItem({ id: 'tinderbox', name: 'Tinderbox', examine: 'Useful for lighting fires.', stackable: false, weightKg: 0.5, value: 1, colorHex: '#6E5238' });
addItem({ id: 'hammer', name: 'Hammer', examine: 'Good for hitting things on an anvil.', stackable: false, weightKg: 0.9, value: 1, equipMeshId: 'wpn_hammer', colorHex: '#6E747A' });
addItem({ id: 'chisel', name: 'Chisel', examine: 'Good for cutting precious gems.', stackable: false, weightKg: 0.2, value: 1, colorHex: '#8E98A4' });
addItem({ id: 'knife', name: 'Knife', examine: 'A sharp whittling knife.', stackable: false, weightKg: 0.3, value: 6, colorHex: '#8E98A4' });
addItem({ id: 'needle', name: 'Needle', examine: 'Used with thread to craft leather.', stackable: false, weightKg: 0.05, value: 1, colorHex: '#BDC4C9' });
addItem({ id: 'thread', name: 'Thread', examine: 'Strong stitching thread.', stackable: true, noteable: false, weightKg: 0, value: 1, colorHex: '#E0DBD0' });
addItem({ id: 'shears', name: 'Shears', examine: 'For shearing woolly sheep.', stackable: false, weightKg: 0.4, value: 1, colorHex: '#8E98A4' });
addItem({ id: 'small_fishing_net', name: 'Small fishing net', examine: 'Useful for catching small fish like shrimps.', stackable: false, weightKg: 1.0, value: 5, equipMeshId: 'wpn_net', colorHex: '#8C7452' });
addItem({ id: 'fishing_rod', name: 'Fishing rod', examine: 'Used with bait to catch sardines and herring.', stackable: false, weightKg: 1.2, value: 5, equipMeshId: 'wpn_rod', colorHex: '#7A5432' });
addItem({ id: 'fly_fishing_rod', name: 'Fly fishing rod', examine: 'Used with feathers to catch trout and salmon.', stackable: false, weightKg: 1.0, value: 5, equipMeshId: 'wpn_rod', colorHex: '#8E683E' });
addItem({ id: 'lobster_pot', name: 'Lobster pot', examine: 'Used to cage lobsters.', stackable: false, weightKg: 2.0, value: 20, colorHex: '#8A6942' });
addItem({ id: 'harpoon', name: 'Harpoon', examine: 'Used to catch tuna and swordfish.', stackable: false, weightKg: 1.5, value: 5, colorHex: '#7B828A' });
addItem({ id: 'pot', name: 'Pot', examine: 'This empty pot can hold flour.', stackable: false, weightKg: 0.5, value: 1, colorHex: '#9E6E46' });
addItem({ id: 'bucket', name: 'Bucket', examine: 'An empty wooden bucket.', stackable: false, weightKg: 1.0, value: 2, colorHex: '#7A5632' });
addItem({ id: 'bucket_of_water', name: 'Bucket of water', examine: 'A bucket full of fresh water.', stackable: false, weightKg: 2.0, value: 6, colorHex: '#3B7EC4' });
addItem({ id: 'bucket_of_milk', name: 'Bucket of milk', examine: 'Fresh milk from a Lumbridge dairy cow.', stackable: false, weightKg: 2.0, value: 12, colorHex: '#F2EFE8' });
addItem({ id: 'pot_of_flour', name: 'Pot of flour', examine: 'Fine milled flour.', stackable: false, weightKg: 1.0, value: 14, colorHex: '#ECE6D6' });
addItem({ id: 'wheat', name: 'Grain', examine: 'Golden wheat ready to be milled into flour.', stackable: false, weightKg: 0.2, value: 2, colorHex: '#C9A93B' });
addItem({ id: 'egg', name: 'Egg', examine: 'A nice fresh chicken egg.', stackable: false, weightKg: 0.1, value: 4, colorHex: '#EDE6D4' });
addItem({ id: 'bread_dough', name: 'Bread dough', examine: 'Bake this on a cooking range to make bread.', stackable: false, weightKg: 0.5, value: 5, colorHex: '#DFD2B4' });
addItem({ id: 'cake_tin', name: 'Cake tin', examine: 'Used for baking cakes.', stackable: false, weightKg: 0.5, value: 10, colorHex: '#8E98A4' });

// Quest Items
addItem({ id: 'goblin_mail', name: 'Goblin mail', examine: 'Armour far too small for a human.', stackable: false, weightKg: 2.0, value: 50, colorHex: '#6E4A2A' });
addItem({ id: 'orange_goblin_mail', name: 'Orange goblin mail', examine: 'Goblin armour dyed bright orange.', stackable: false, tradeable: false, noteable: false, weightKg: 2.0, value: 50, colorHex: '#D96B20' });
addItem({ id: 'blue_goblin_mail', name: 'Blue goblin mail', examine: 'Goblin armour dyed bright blue.', stackable: false, tradeable: false, noteable: false, weightKg: 2.0, value: 50, colorHex: '#285EC4' });
addItem({ id: 'red_dye', name: 'Red dye', examine: 'A bottle of crimson dye.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#C92424' });
addItem({ id: 'yellow_dye', name: 'Yellow dye', examine: 'A bottle of bright yellow dye.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#E0C424' });
addItem({ id: 'orange_dye', name: 'Orange dye', examine: 'A bottle of vivid orange dye.', stackable: false, weightKg: 0.1, value: 10, colorHex: '#E07820' });
addItem({ id: 'blue_dye', name: 'Blue dye', examine: 'A bottle of royal blue dye.', stackable: false, weightKg: 0.1, value: 10, colorHex: '#285EC4' });
addItem({ id: 'amulet_of_ghostspeak', name: 'Ghostspeak amulet', examine: 'Allows you to understand the spirits of the dead.', stackable: false, tradeable: false, noteable: false, weightKg: 0.1, value: 36, equipSlot: 'neck', equipMeshId: 'amulet', metalTier: 'silver', colorHex: '#BDC4C9' });
addItem({ id: 'muddy_skull', name: 'Muddy skull', examine: 'The stolen skull of the Lumbridge graveyard ghost.', stackable: false, tradeable: false, noteable: false, weightKg: 0.8, value: 1, colorHex: '#B8AD98' });
addItem({ id: 'air_talisman', name: 'Air talisman', examine: 'A mysterious talisman pulling toward the Air Altar.', stackable: false, weightKg: 0.1, value: 50, colorHex: '#D4DCE3' });
addItem({ id: 'research_package', name: 'Research package', examine: 'Sealed magical research for Aubury in Varrock.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#A68860' });
addItem({ id: 'research_notes', name: 'Research notes', examine: 'Aubury\'s detailed notes for Archmage Sedridor.', stackable: false, tradeable: false, noteable: false, weightKg: 0.1, value: 1, colorHex: '#DFD2B2' });
addItem({ id: 'garlic', name: 'Garlic', examine: 'Vampyres cannot stand the smell of this.', stackable: false, weightKg: 0.1, value: 3, colorHex: '#EAE4D4' });
addItem({ id: 'stake', name: 'Stake', examine: 'A sharp wooden stake for slaying a vampyre.', stackable: false, tradeable: false, noteable: false, weightKg: 0.3, value: 5, colorHex: '#6E4C2E' });

// ============================================================================
// 2. LOGS, ORES, BARS, CRAFTING MATERIALS & GEMS
// ============================================================================
addItem({ id: 'logs', name: 'Logs', examine: 'A number of wooden logs.', stackable: false, weightKg: 2.0, value: 4, firemakingLevel: 1, firemakingXp: 40.0, colorHex: '#6E4E2E' });
addItem({ id: 'oak_logs', name: 'Oak logs', examine: 'Logs cut from an oak tree.', stackable: false, weightKg: 2.0, value: 20, firemakingLevel: 15, firemakingXp: 60.0, colorHex: '#825F38' });
addItem({ id: 'willow_logs', name: 'Willow logs', examine: 'Logs cut from a willow tree.', stackable: false, weightKg: 2.0, value: 40, firemakingLevel: 30, firemakingXp: 90.0, colorHex: '#5E5036' });
addItem({ id: 'yew_logs', name: 'Yew logs', examine: 'Dense logs cut from a yew tree.', stackable: false, weightKg: 2.0, value: 160, firemakingLevel: 60, firemakingXp: 202.5, colorHex: '#4A3428' });

addItem({ id: 'rune_essence', name: 'Rune essence', examine: 'Uncharged stone ready to be bound at a Runecrafting Altar.', stackable: false, weightKg: 1.0, value: 12, colorHex: '#C8C5BC' });
addItem({ id: 'clay', name: 'Clay', examine: 'Soft modelling clay.', stackable: false, weightKg: 1.5, value: 5, colorHex: '#9E764E' });
addItem({ id: 'copper_ore', name: 'Copper ore', examine: 'This needs refining with tin.', stackable: false, weightKg: 2.2, value: 18, colorHex: '#B86632' });
addItem({ id: 'tin_ore', name: 'Tin ore', examine: 'This needs refining with copper.', stackable: false, weightKg: 2.2, value: 18, colorHex: '#C4C9CE' });
addItem({ id: 'iron_ore', name: 'Iron ore', examine: 'This needs refining in a furnace.', stackable: false, weightKg: 2.2, value: 45, colorHex: '#5E4638' });
addItem({ id: 'silver_ore', name: 'Silver ore', examine: 'Raw silver ore.', stackable: false, weightKg: 2.2, value: 75, colorHex: '#D4DCE3' });
addItem({ id: 'coal', name: 'Coal', examine: 'Hmm a non-renewable energy source!', stackable: false, weightKg: 2.2, value: 120, colorHex: '#242326' });
addItem({ id: 'gold_ore', name: 'Gold ore', examine: 'Gleaming unrefined gold.', stackable: false, weightKg: 2.2, value: 180, colorHex: '#D9A626' });
addItem({ id: 'mithril_ore', name: 'Mithril ore', examine: 'High-grade blue mithril ore.', stackable: false, weightKg: 2.2, value: 260, colorHex: '#3B427A' });
addItem({ id: 'adamantite_ore', name: 'Adamantite ore', examine: 'Dense emerald-green adamantite ore.', stackable: false, weightKg: 2.7, value: 650, colorHex: '#3B7550' });
addItem({ id: 'runite_ore', name: 'Runite ore', examine: 'Legendary cyan runite ore.', stackable: false, weightKg: 2.7, value: 3200, colorHex: '#3A89A8' });

addItem({ id: 'bronze_bar', name: 'Bronze bar', examine: 'It\'s a bar of bronze.', stackable: false, weightKg: 1.8, value: 36, metalTier: 'bronze', colorHex: '#8B5A2B' });
addItem({ id: 'iron_bar', name: 'Iron bar', examine: 'It\'s a bar of iron.', stackable: false, weightKg: 1.8, value: 90, metalTier: 'iron', colorHex: '#5D6268' });
addItem({ id: 'silver_bar', name: 'Silver bar', examine: 'It\'s a bar of silver.', stackable: false, weightKg: 1.8, value: 150, metalTier: 'silver', colorHex: '#BDC4C9' });
addItem({ id: 'steel_bar', name: 'Steel bar', examine: 'It\'s a bar of steel.', stackable: false, weightKg: 1.8, value: 350, metalTier: 'steel', colorHex: '#8E98A4' });
addItem({ id: 'gold_bar', name: 'Gold bar', examine: 'It\'s a bar of pure gold.', stackable: false, weightKg: 1.8, value: 300, metalTier: 'gold', colorHex: '#D9A426' });
addItem({ id: 'mithril_bar', name: 'Mithril bar', examine: 'It\'s a bar of mithril.', stackable: false, weightKg: 1.8, value: 750, metalTier: 'mithril', colorHex: '#3A4070' });
addItem({ id: 'adamantite_bar', name: 'Adamantite bar', examine: 'It\'s a bar of adamantite.', stackable: false, weightKg: 1.8, value: 1800, metalTier: 'adamant', colorHex: '#39694B' });
addItem({ id: 'runite_bar', name: 'Runite bar', examine: 'It\'s a bar of runite.', stackable: false, weightKg: 1.8, value: 9500, metalTier: 'rune', colorHex: '#397E9E' });

// Crafting materials & Gems
addItem({ id: 'wool', name: 'Wool', examine: 'Soft woolly fleece freshly sheared from a sheep.', stackable: false, weightKg: 0.2, value: 12, colorHex: '#EDEAE0' });
addItem({ id: 'ball_of_wool', name: 'Ball of wool', examine: 'Spun wool ready for crafting.', stackable: false, weightKg: 0.2, value: 24, colorHex: '#E5E0D0' });
addItem({ id: 'cowhide', name: 'Cowhide', examine: 'I should take this to Ellis the tanner in Al Kharid.', stackable: false, weightKg: 1.0, value: 65, colorHex: '#8A6648' });
addItem({ id: 'leather', name: 'Leather', examine: 'Soft tanned cowhide.', stackable: false, weightKg: 0.8, value: 85, metalTier: 'leather', colorHex: '#7A532E' });
addItem({ id: 'hard_leather', name: 'Hard leather', examine: 'Stiff toughened leather.', stackable: false, weightKg: 1.0, value: 120, metalTier: 'hard_leather', colorHex: '#5E3E22' });

addItem({ id: 'uncut_sapphire', name: 'Uncut sapphire', examine: 'This would be worth more cut with a chisel.', stackable: false, weightKg: 0.1, value: 250, colorHex: '#2852B8' });
addItem({ id: 'uncut_emerald', name: 'Uncut emerald', examine: 'This would be worth more cut with a chisel.', stackable: false, weightKg: 0.1, value: 500, colorHex: '#249448' });
addItem({ id: 'uncut_ruby', name: 'Uncut ruby', examine: 'This would be worth more cut with a chisel.', stackable: false, weightKg: 0.1, value: 1000, colorHex: '#C42228' });
addItem({ id: 'uncut_diamond', name: 'Uncut diamond', examine: 'This would be worth more cut with a chisel.', stackable: false, weightKg: 0.1, value: 2000, colorHex: '#E8F2F8' });
addItem({ id: 'sapphire', name: 'Sapphire', examine: 'A brilliantly cut blue sapphire.', stackable: false, weightKg: 0.1, value: 450, colorHex: '#386CE0' });
addItem({ id: 'emerald', name: 'Emerald', examine: 'A brilliantly cut green emerald.', stackable: false, weightKg: 0.1, value: 850, colorHex: '#2EC45A' });
addItem({ id: 'ruby', name: 'Ruby', examine: 'A brilliantly cut crimson ruby.', stackable: false, weightKg: 0.1, value: 1600, colorHex: '#E02832' });
addItem({ id: 'diamond', name: 'Diamond', examine: 'A flawlessly cut diamond.', stackable: false, weightKg: 0.1, value: 3200, colorHex: '#F5FBFF' });

// ============================================================================
// 3. FOOD (RAW, COOKED, BURNT, DRINKS)
// ============================================================================
addItem({ id: 'raw_shrimps', name: 'Raw shrimps', examine: 'I should cook these over a fire or range.', stackable: false, weightKg: 0.2, value: 5, colorHex: '#94869E' });
addItem({ id: 'shrimps', name: 'Shrimps', examine: 'Some nicely cooked shrimps.', stackable: false, weightKg: 0.2, value: 12, healAmount: 3, colorHex: '#DE7A54' });
addItem({ id: 'burnt_shrimps', name: 'Burnt shrimp', examine: 'Oops! Completely charred.', stackable: false, weightKg: 0.2, value: 1, colorHex: '#2A2826' });

addItem({ id: 'raw_anchovies', name: 'Raw anchovies', examine: 'Tiny silvery fish.', stackable: false, weightKg: 0.2, value: 15, colorHex: '#8E9AA6' });
addItem({ id: 'anchovies', name: 'Anchovies', examine: 'Salty cooked anchovies.', stackable: false, weightKg: 0.2, value: 25, healAmount: 1, colorHex: '#B88A66' });
addItem({ id: 'burnt_anchovies', name: 'Burnt fish', examine: 'Charred beyond recognition.', stackable: false, weightKg: 0.2, value: 1, colorHex: '#2A2826' });

addItem({ id: 'raw_sardine', name: 'Raw sardine', examine: 'A fresh sardine.', stackable: false, weightKg: 0.3, value: 10, colorHex: '#7A8D9E' });
addItem({ id: 'sardine', name: 'Sardine', examine: 'A tasty cooked sardine.', stackable: false, weightKg: 0.3, value: 18, healAmount: 4, colorHex: '#B87C4C' });

addItem({ id: 'raw_herring', name: 'Raw herring', examine: 'A raw herring.', stackable: false, weightKg: 0.3, value: 15, colorHex: '#728A94' });
addItem({ id: 'herring', name: 'Herring', examine: 'A nicely cooked herring.', stackable: false, weightKg: 0.3, value: 25, healAmount: 5, colorHex: '#C2824E' });

addItem({ id: 'raw_trout', name: 'Raw trout', examine: 'A freshly caught river trout.', stackable: false, weightKg: 0.4, value: 35, colorHex: '#6E8578' });
addItem({ id: 'trout', name: 'Trout', examine: 'A delicious grilled trout.', stackable: false, weightKg: 0.4, value: 55, healAmount: 7, colorHex: '#C48452' });

addItem({ id: 'raw_salmon', name: 'Raw salmon', examine: 'A plump river salmon.', stackable: false, weightKg: 0.5, value: 55, colorHex: '#A67872' });
addItem({ id: 'salmon', name: 'Salmon', examine: 'A hearty cooked salmon.', stackable: false, weightKg: 0.5, value: 80, healAmount: 9, colorHex: '#E07852' });

addItem({ id: 'raw_tuna', name: 'Raw tuna', examine: 'A hefty raw tuna.', stackable: false, weightKg: 0.6, value: 85, colorHex: '#5C7288' });
addItem({ id: 'tuna', name: 'Tuna', examine: 'A filling cooked tuna.', stackable: false, weightKg: 0.6, value: 115, healAmount: 10, colorHex: '#BD7E4E' });

addItem({ id: 'raw_lobster', name: 'Raw lobster', examine: 'A live dark-brown lobster.', stackable: false, weightKg: 0.6, value: 150, colorHex: '#6B4236' });
addItem({ id: 'lobster', name: 'Lobster', examine: 'A classic adventurer\'s favourite!', stackable: false, weightKg: 0.6, value: 210, healAmount: 12, colorHex: '#D43824' });
addItem({ id: 'burnt_lobster', name: 'Burnt lobster', examine: 'Ruined lobster.', stackable: false, weightKg: 0.6, value: 1, colorHex: '#262422' });

addItem({ id: 'raw_swordfish', name: 'Raw swordfish', examine: 'A sharp-billed raw swordfish.', stackable: false, weightKg: 0.7, value: 260, colorHex: '#52708A' });
addItem({ id: 'swordfish', name: 'Swordfish', examine: 'A prized cooked swordfish.', stackable: false, weightKg: 0.7, value: 340, healAmount: 14, colorHex: '#C98E5A' });

addItem({ id: 'shark', name: 'Shark', examine: 'I\'d better be careful eating this.', stackable: false, weightKg: 0.8, value: 780, healAmount: 20, colorHex: '#8C7A6B' });

addItem({ id: 'raw_chicken', name: 'Raw chicken', examine: 'Needs cooking before eating.', stackable: false, weightKg: 0.4, value: 4, colorHex: '#E6B8A8' });
addItem({ id: 'cooked_chicken', name: 'Cooked chicken', examine: 'Crispy golden roasted chicken.', stackable: false, weightKg: 0.4, value: 12, healAmount: 3, colorHex: '#B87234' });
addItem({ id: 'raw_beef', name: 'Raw beef', examine: 'Fresh beef from a cow.', stackable: false, weightKg: 0.5, value: 5, colorHex: '#B84242' });
addItem({ id: 'raw_rat_meat', name: 'Raw rat meat', examine: 'Not very appetising.', stackable: false, weightKg: 0.3, value: 3, colorHex: '#A64E4E' });
addItem({ id: 'cooked_meat', name: 'Cooked meat', examine: 'Nicely seared meat.', stackable: false, weightKg: 0.4, value: 12, healAmount: 3, colorHex: '#7A4626' });
addItem({ id: 'burnt_meat', name: 'Burnt meat', examine: 'Too crispy.', stackable: false, weightKg: 0.4, value: 1, colorHex: '#242220' });

addItem({ id: 'bread', name: 'Bread', examine: 'Freshly baked golden bread.', stackable: false, weightKg: 0.3, value: 18, healAmount: 5, colorHex: '#C7924A' });
addItem({ id: 'burnt_bread', name: 'Burnt bread', examine: 'Hard as a brick.', stackable: false, weightKg: 0.3, value: 1, colorHex: '#262422' });
addItem({ id: 'cake', name: 'Cake', examine: 'A delicious frosted sponge cake.', stackable: false, weightKg: 0.5, value: 50, healAmount: 4, edibleNextItemId: 'cake_2_3', colorHex: '#E6C282' });
addItem({ id: 'cake_2_3', name: '2/3 cake', examine: 'Two-thirds of a tasty cake.', stackable: false, weightKg: 0.3, value: 32, healAmount: 4, edibleNextItemId: 'slice_of_cake', colorHex: '#E6C282' });
addItem({ id: 'slice_of_cake', name: 'Slice of cake', examine: 'The last slice of cake.', stackable: false, weightKg: 0.2, value: 16, healAmount: 4, colorHex: '#E6C282' });
addItem({ id: 'chocolate_slice', name: 'Chocolate slice', examine: 'A rich slice of chocolate cake.', stackable: false, weightKg: 0.2, value: 30, healAmount: 5, colorHex: '#59341C' });

addItem({ id: 'beer', name: 'Beer', examine: 'A frothy mug of Varrock ale.', stackable: false, weightKg: 0.4, value: 2, healAmount: 1, edibleBoost: { skill: 'strength', amount: 1 }, colorHex: '#C98A28' });
addItem({ id: 'cup_of_tea', name: 'Cup of tea', examine: 'A nice steaming cup of Varrock tea.', stackable: false, weightKg: 0.2, value: 15, healAmount: 3, edibleBoost: { skill: 'attack', amount: 3 }, colorHex: '#9C6234' });
addItem({ id: 'jug_of_wine', name: 'Jug of wine', examine: 'Restores 11 Hitpoints, slightly lowers Attack.', stackable: false, weightKg: 0.6, value: 20, healAmount: 11, colorHex: '#7A1E2E' });

// ============================================================================
// 4. RUNES
// ============================================================================
addItem({ id: 'air_rune', name: 'Air rune', examine: 'One of the 4 basic elemental runes.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#ECEFF2' });
addItem({ id: 'water_rune', name: 'Water rune', examine: 'One of the 4 basic elemental runes.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#2882D4' });
addItem({ id: 'earth_rune', name: 'Earth rune', examine: 'One of the 4 basic elemental runes.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#7A5A32' });
addItem({ id: 'fire_rune', name: 'Fire rune', examine: 'One of the 4 basic elemental runes.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#E8541E' });
addItem({ id: 'mind_rune', name: 'Mind rune', examine: 'Used for Strike combat spells.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#E09224' });
addItem({ id: 'body_rune', name: 'Body rune', examine: 'Used for Curse spells.', stackable: true, noteable: false, weightKg: 0, value: 4, colorHex: '#3B64B8' });
addItem({ id: 'cosmic_rune', name: 'Cosmic rune', examine: 'Used for enchantment spells.', stackable: true, noteable: false, weightKg: 0, value: 50, colorHex: '#E8D838' });
addItem({ id: 'chaos_rune', name: 'Chaos rune', examine: 'Used for Bolt combat spells.', stackable: true, noteable: false, weightKg: 0, value: 90, colorHex: '#C96824' });
addItem({ id: 'nature_rune', name: 'Nature rune', examine: 'Used for Alchemy, Bind, and Superheat.', stackable: true, noteable: false, weightKg: 0, value: 180, colorHex: '#2E8C3B' });
addItem({ id: 'law_rune', name: 'Law rune', examine: 'Used for Teleportation spells.', stackable: true, noteable: false, weightKg: 0, value: 240, colorHex: '#2E58C9' });
addItem({ id: 'death_rune', name: 'Death rune', examine: 'High-level combat rune.', stackable: true, noteable: false, weightKg: 0, value: 300, colorHex: '#E6E4DC' });

// ============================================================================
// 5. POTIONS (4-DOSE -> 3 -> 2 -> 1 -> VIAL)
// ============================================================================
function addPotionFamily(
  baseId: string,
  displayName: string,
  value4: number,
  colorHex: string,
  effect: Omit<PotionEffect, 'nextItemId'>
): void {
  for (let d = 4; d >= 1; d--) {
    addItem({
      id: `${baseId}_${d}`,
      name: `${displayName}(${d})`,
      examine: `${d} dose${d > 1 ? 's' : ''} of ${displayName.toLowerCase()}.`,
      stackable: false,
      weightKg: 0.15,
      value: Math.max(10, Math.floor((value4 * d) / 4)),
      colorHex,
      potionEffect: {
        ...effect,
        nextItemId: d > 1 ? `${baseId}_${d - 1}` : 'vial',
      },
    });
  }
}

addPotionFamily('attack_potion', 'Attack potion', 80, '#44B8C4', { stat: 'attack', flatBoost: 3, pctBoost: 0.1 });
addPotionFamily('strength_potion', 'Strength potion', 120, '#D4B838', { stat: 'strength', flatBoost: 3, pctBoost: 0.1 });
addPotionFamily('defence_potion', 'Defence potion', 90, '#4EA84E', { stat: 'defence', flatBoost: 3, pctBoost: 0.1 });
addPotionFamily('super_attack', 'Super attack', 650, '#2B6CE0', { stat: 'attack', flatBoost: 5, pctBoost: 0.15 });
addPotionFamily('super_strength', 'Super strength', 1400, '#ECECE6', { stat: 'strength', flatBoost: 5, pctBoost: 0.15 });
addPotionFamily('super_defence', 'Super defence', 750, '#D49E2A', { stat: 'defence', flatBoost: 5, pctBoost: 0.15 });
addPotionFamily('prayer_potion', 'Prayer potion', 2200, '#5EE0A8', { stat: 'prayer', flatBoost: 7, pctBoost: 0.25 });
addPotionFamily('energy_potion', 'Energy potion', 320, '#C9428C', { stat: 'run_energy', energyRestore: 1000 });

// ============================================================================
// 6. METAL WEAPONS, TOOLS & ARMOUR (BRONZE -> RUNE + BLACK TOOLS + DRAGON)
// ============================================================================
interface MetalTierProfile {
  tier: MetalTier;
  prefix: string;
  label: string;
  atkReq: number;
  defReq: number;
  wcReq: number;
  mineReq: number;
  axeMult: number;
  pickCycles: number;
  priceMult: number;
  scimAtk: number;
  scimStr: number;
  plateDef: number;
  legsDef: number;
  helmDef: number;
  kiteDef: number;
}

const CORE_METALS: readonly MetalTierProfile[] = [
  { tier: 'bronze', prefix: 'bronze', label: 'Bronze', atkReq: 1, defReq: 1, wcReq: 1, mineReq: 1, axeMult: 1.0, pickCycles: 8, priceMult: 1, scimAtk: 7, scimStr: 6, plateDef: 15, legsDef: 8, helmDef: 5, kiteDef: 7 },
  { tier: 'iron', prefix: 'iron', label: 'Iron', atkReq: 1, defReq: 1, wcReq: 1, mineReq: 1, axeMult: 1.5, pickCycles: 7, priceMult: 3.5, scimAtk: 10, scimStr: 9, plateDef: 21, legsDef: 11, helmDef: 7, kiteDef: 10 },
  { tier: 'steel', prefix: 'steel', label: 'Steel', atkReq: 5, defReq: 5, wcReq: 6, mineReq: 6, axeMult: 2.0, pickCycles: 6, priceMult: 12.5, scimAtk: 15, scimStr: 14, plateDef: 32, legsDef: 17, helmDef: 10, kiteDef: 16 },
  { tier: 'mithril', prefix: 'mithril', label: 'Mithril', atkReq: 20, defReq: 20, wcReq: 21, mineReq: 21, axeMult: 2.5, pickCycles: 5, priceMult: 32.5, scimAtk: 21, scimStr: 20, plateDef: 46, legsDef: 24, helmDef: 15, kiteDef: 22 },
  { tier: 'adamant', prefix: 'adamant', label: 'Adamant', atkReq: 30, defReq: 30, wcReq: 31, mineReq: 31, axeMult: 3.0, pickCycles: 4, priceMult: 80, scimAtk: 29, scimStr: 28, plateDef: 65, legsDef: 33, helmDef: 22, kiteDef: 31 },
  { tier: 'rune', prefix: 'rune', label: 'Rune', atkReq: 40, defReq: 40, wcReq: 41, mineReq: 41, axeMult: 3.5, pickCycles: 3, priceMult: 800, scimAtk: 45, scimStr: 44, plateDef: 82, legsDef: 51, helmDef: 30, kiteDef: 46 },
];

for (const m of CORE_METALS) {
  const col = METAL_TIER_COLORS[m.tier];
  const atkReq = m.atkReq > 1 ? { attack: m.atkReq } : undefined;
  const defReq = m.defReq > 1 ? { defence: m.defReq } : undefined;

  // Dagger (4t)
  addItem({
    id: `${m.prefix}_dagger`, name: `${m.label} dagger`, examine: `Short but pointy ${m.label.toLowerCase()} dagger.`,
    stackable: false, weightKg: 0.4, value: Math.round(10 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 4, attackRange: 1, weaponStyle: 'dagger', metalTier: m.tier, equipMeshId: 'wpn_dagger', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: Math.round(m.scimAtk * 0.56), slashAtk: Math.round(m.scimAtk * 0.28), crushAtk: -4, meleeStr: Math.round(m.scimStr * 0.52) },
  });

  // Axe (5t, Woodcutting tool)
  addItem({
    id: `${m.prefix}_axe`, name: `${m.label} axe`, examine: `A woodcutter's ${m.label.toLowerCase()} axe.`,
    stackable: false, weightKg: 1.5, value: Math.round(16 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 5, attackRange: 1, weaponStyle: 'axe', metalTier: m.tier, equipMeshId: 'wpn_axe', colorHex: col,
    reqLevels: atkReq,
    axeTier: { wcLevel: m.wcReq, mult: m.axeMult },
    bonuses: { stabAtk: -2, slashAtk: Math.round(m.scimAtk * 0.78), crushAtk: Math.round(m.scimAtk * 0.45), meleeStr: Math.round(m.scimStr * 0.8) },
  });

  // Pickaxe (5t, Mining tool)
  addItem({
    id: `${m.prefix}_pickaxe`, name: `${m.label} pickaxe`, examine: `Used for mining rocks.`,
    stackable: false, weightKg: 2.2, value: Math.round(16 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 5, attackRange: 1, weaponStyle: 'pickaxe', metalTier: m.tier, equipMeshId: 'wpn_pickaxe', colorHex: col,
    reqLevels: atkReq,
    pickaxeTier: { miningLevel: m.mineReq, cycleTicks: m.pickCycles },
    bonuses: { stabAtk: Math.round(m.scimAtk * 0.65), slashAtk: -2, crushAtk: Math.round(m.scimAtk * 0.55), meleeStr: Math.round(m.scimStr * 0.68) },
  });

  // Mace (5t, +prayer bonus!)
  addItem({
    id: `${m.prefix}_mace`, name: `${m.label} mace`, examine: `A spiky ${m.label.toLowerCase()} mace.`,
    stackable: false, weightKg: 1.8, value: Math.round(18 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 5, attackRange: 1, weaponStyle: 'mace', metalTier: m.tier, equipMeshId: 'wpn_mace', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: Math.round(m.scimAtk * 0.5), slashAtk: -2, crushAtk: Math.round(m.scimAtk * 0.84), meleeStr: Math.round(m.scimStr * 0.8), prayer: m.tier === 'rune' ? 4 : m.tier === 'adamant' ? 3 : m.tier === 'mithril' ? 2 : 1 },
  });

  // Sword / Shortsword (4t)
  addItem({
    id: `${m.prefix}_sword`, name: `${m.label} sword`, examine: `A razor-sharp ${m.label.toLowerCase()} shortsword.`,
    stackable: false, weightKg: 1.8, value: Math.round(26 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 4, attackRange: 1, weaponStyle: 'sword', metalTier: m.tier, equipMeshId: 'wpn_sword', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: Math.round(m.scimAtk * 0.84), slashAtk: Math.round(m.scimAtk * 0.6), crushAtk: -2, meleeStr: Math.round(m.scimStr * 0.86) },
  });

  // Scimitar (4t — iconic OSRS BiS DPS!)
  addItem({
    id: `${m.prefix}_scimitar`, name: `${m.label} scimitar`, examine: `A vicious curved ${m.label.toLowerCase()} sword.`,
    stackable: false, weightKg: 1.8, value: Math.round(32 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 4, attackRange: 1, weaponStyle: 'scimitar', metalTier: m.tier, equipMeshId: 'wpn_scimitar', colorHex: col,
    reqLevels: atkReq,
    specialAttack: m.tier === 'rune' ? { id: 'iron_cleave', name: 'Iron Cleave', energyCost: 50, accuracyMult: 1.15, damageMult: 1.15, hits: 1 } : undefined,
    bonuses: { stabAtk: Math.max(1, Math.round(m.scimAtk * 0.16)), slashAtk: m.scimAtk, crushAtk: -2, slashDef: 1, meleeStr: m.scimStr },
  });

  // Longsword (5t)
  addItem({
    id: `${m.prefix}_longsword`, name: `${m.label} longsword`, examine: `A classic balanced ${m.label.toLowerCase()} longsword.`,
    stackable: false, weightKg: 1.8, value: Math.round(40 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 5, attackRange: 1, weaponStyle: 'longsword', metalTier: m.tier, equipMeshId: 'wpn_longsword', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: Math.round(m.scimAtk * 0.84), slashAtk: Math.round(m.scimAtk * 1.05), crushAtk: -2, slashDef: 1, meleeStr: Math.round(m.scimStr * 1.1) },
  });

  // Battleaxe (6t)
  addItem({
    id: `${m.prefix}_battleaxe`, name: `${m.label} battleaxe`, examine: `A brutal heavy ${m.label.toLowerCase()} battleaxe.`,
    stackable: false, weightKg: 2.7, value: Math.round(52 * m.priceMult), equipSlot: 'weapon',
    attackSpeed: 6, attackRange: 1, weaponStyle: 'battleaxe', metalTier: m.tier, equipMeshId: 'wpn_battleaxe', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: -2, slashAtk: Math.round(m.scimAtk * 1.06), crushAtk: Math.round(m.scimAtk * 0.9), meleeStr: Math.round(m.scimStr * 1.45) },
  });

  // 2H Sword (7t, two-handed)
  addItem({
    id: `${m.prefix}_2h_sword`, name: `${m.label} 2h sword`, examine: `A massive two-handed ${m.label.toLowerCase()} broadsword.`,
    stackable: false, weightKg: 3.6, value: Math.round(80 * m.priceMult), equipSlot: 'weapon', twoHanded: true,
    attackSpeed: 7, attackRange: 1, weaponStyle: 'two_handed', metalTier: m.tier, equipMeshId: 'wpn_2h', colorHex: col,
    reqLevels: atkReq,
    bonuses: { stabAtk: -4, slashAtk: Math.round(m.scimAtk * 1.53), crushAtk: Math.round(m.scimAtk * 1.24), magicAtk: -4, meleeStr: Math.round(m.scimStr * 1.59) },
  });

  // Arrowtips (stackable, forged on Anvil)
  addItem({
    id: `${m.prefix}_arrowtips`, name: `${m.label} arrowtips`, examine: `Attach these to headless arrows.`,
    stackable: true, noteable: false, weightKg: 0, value: Math.max(1, Math.round(1 * m.priceMult * 0.4)),
    metalTier: m.tier, colorHex: col,
  });

  // Med Helm
  addItem({
    id: `${m.prefix}_med_helm`, name: `${m.label} med helm`, examine: `An open-faced ${m.label.toLowerCase()} helmet.`,
    stackable: false, weightKg: 1.8, value: Math.round(24 * m.priceMult), equipSlot: 'head',
    metalTier: m.tier, equipMeshId: 'helm_med', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -3, rangedAtk: -1, stabDef: Math.round(m.helmDef * 0.65), slashDef: Math.round(m.helmDef * 0.7), crushDef: Math.round(m.helmDef * 0.6), magicDef: -1, rangedDef: Math.round(m.helmDef * 0.65) },
  });

  // Full Helm
  addItem({
    id: `${m.prefix}_full_helm`, name: `${m.label} full helm`, examine: `An enclosed ${m.label.toLowerCase()} great helmet.`,
    stackable: false, weightKg: 2.7, value: Math.round(44 * m.priceMult), equipSlot: 'head',
    metalTier: m.tier, equipMeshId: 'helm_full', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: m.helmDef, slashDef: Math.round(m.helmDef * 1.06), crushDef: Math.round(m.helmDef * 0.9), magicDef: -1, rangedDef: m.helmDef },
  });

  // Sq Shield
  addItem({
    id: `${m.prefix}_sq_shield`, name: `${m.label} sq shield`, examine: `A compact square ${m.label.toLowerCase()} shield.`,
    stackable: false, weightKg: 3.1, value: Math.round(48 * m.priceMult), equipSlot: 'shield',
    metalTier: m.tier, equipMeshId: 'shield_sq', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: Math.round(m.kiteDef * 0.76), slashDef: Math.round(m.kiteDef * 0.8), crushDef: Math.round(m.kiteDef * 0.75), magicDef: -1, rangedDef: Math.round(m.kiteDef * 0.78) },
  });

  // Kiteshield
  addItem({
    id: `${m.prefix}_kiteshield`, name: `${m.label} kiteshield`, examine: `A tall iconic ${m.label.toLowerCase()} kiteshield.`,
    stackable: false, weightKg: 5.4, value: Math.round(68 * m.priceMult), equipSlot: 'shield',
    metalTier: m.tier, equipMeshId: 'shield_kite', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -8, rangedAtk: -2, stabDef: Math.round(m.kiteDef * 0.96), slashDef: Math.round(m.kiteDef * 1.04), crushDef: m.kiteDef, magicDef: -1, rangedDef: m.kiteDef },
  });

  // Chainbody
  addItem({
    id: `${m.prefix}_chainbody`, name: `${m.label} chainbody`, examine: `Interlocking ${m.label.toLowerCase()} mail rings.`,
    stackable: false, weightKg: 6.8, value: Math.round(60 * m.priceMult), equipSlot: 'body',
    metalTier: m.tier, equipMeshId: 'armor_chainbody', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -15, rangedAtk: -8, stabDef: Math.round(m.plateDef * 0.62), slashDef: Math.round(m.plateDef * 0.8), crushDef: Math.round(m.plateDef * 0.88), magicDef: -3, rangedDef: Math.round(m.plateDef * 0.68) },
  });

  // Platelegs
  addItem({
    id: `${m.prefix}_platelegs`, name: `${m.label} platelegs`, examine: `Heavy ${m.label.toLowerCase()} leg armour.`,
    stackable: false, weightKg: 9.0, value: Math.round(80 * m.priceMult), equipSlot: 'legs',
    metalTier: m.tier, equipMeshId: 'armor_platelegs', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -21, rangedAtk: -11, stabDef: m.legsDef, slashDef: Math.round(m.legsDef * 0.96), crushDef: Math.round(m.legsDef * 0.92), magicDef: -4, rangedDef: m.legsDef },
  });

  // Platebody
  addItem({
    id: `${m.prefix}_platebody`, name: `${m.label} platebody`, examine: `Provides excellent chest protection.`,
    stackable: false, weightKg: 9.9, value: Math.round(160 * m.priceMult), equipSlot: 'body',
    metalTier: m.tier, equipMeshId: 'armor_platebody', colorHex: col, reqLevels: defReq,
    bonuses: { magicAtk: -30, rangedAtk: -15, stabDef: m.plateDef, slashDef: Math.round(m.plateDef * 0.98), crushDef: Math.round(m.plateDef * 0.88), magicDef: -6, rangedDef: m.plateDef },
  });
}

// Special & Iconic Extra Weapons/Shields (Black tools, Bronze Spear, Wooden Shield, Anti-Dragon Shield, Dragon Gear!)
addItem({
  id: 'black_axe', name: 'Black axe', examine: 'A dark obsidian-forged woodcutting axe.',
  stackable: false, weightKg: 1.5, value: 384, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1,
  weaponStyle: 'axe', metalTier: 'black', equipMeshId: 'wpn_axe', colorHex: METAL_TIER_COLORS.black,
  reqLevels: { attack: 10 }, axeTier: { wcLevel: 11, mult: 2.25 },
  bonuses: { slashAtk: 14, crushAtk: 8, meleeStr: 13 },
});
addItem({
  id: 'black_pickaxe', name: 'Black pickaxe', examine: 'A lightweight black mining pickaxe.',
  stackable: false, weightKg: 0.1, value: 420, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1,
  weaponStyle: 'pickaxe', metalTier: 'black', equipMeshId: 'wpn_pickaxe', colorHex: METAL_TIER_COLORS.black,
  reqLevels: { attack: 10 }, pickaxeTier: { miningLevel: 11, cycleTicks: 5 },
  bonuses: { stabAtk: 12, crushAtk: 10, meleeStr: 11 },
});
addItem({
  id: 'bronze_spear', name: 'Bronze spear', examine: 'A crude bronze-tipped wooden spear.',
  stackable: false, weightKg: 2.2, value: 26, equipSlot: 'weapon', twoHanded: true, attackSpeed: 5, attackRange: 1,
  weaponStyle: 'sword', metalTier: 'bronze', equipMeshId: 'wpn_spear', colorHex: METAL_TIER_COLORS.bronze,
  bonuses: { stabAtk: 5, slashAtk: 4, crushAtk: 4, meleeStr: 6 },
});
addItem({
  id: 'wooden_shield', name: 'Wooden shield', examine: 'A sturdy plank wooden shield.',
  stackable: false, weightKg: 3.1, value: 20, equipSlot: 'shield', metalTier: 'wood',
  equipMeshId: 'shield_wood', colorHex: METAL_TIER_COLORS.wood,
  bonuses: { magicAtk: -8, rangedAtk: -2, stabDef: 3, slashDef: 4, crushDef: 3, magicDef: -1, rangedDef: 4 },
});
addItem({
  id: 'anti_dragon_shield', name: 'Anti-dragon shield', examine: 'Protects against dragonfire.',
  stackable: false, weightKg: 4.0, value: 2000, equipSlot: 'shield', metalTier: 'dragon',
  equipMeshId: 'shield_anti_dragon', colorHex: '#D96B20',
  bonuses: { stabDef: 7, slashDef: 8, crushDef: 7, magicDef: 4, rangedDef: 7 },
});
addItem({
  id: 'dragon_dagger', name: 'Dragon dagger', examine: 'A deadly crimson dragon dagger with Puncture special!',
  stackable: false, weightKg: 0.4, value: 30000, equipSlot: 'weapon', attackSpeed: 4, attackRange: 1,
  weaponStyle: 'dagger', metalTier: 'dragon', equipMeshId: 'wpn_dagger', colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  specialAttack: { id: 'puncture', name: 'Puncture', energyCost: 25, accuracyMult: 1.15, damageMult: 1.15, hits: 2 },
  bonuses: { stabAtk: 40, slashAtk: 25, crushAtk: -4, magicAtk: 1, meleeStr: 40 },
});
addItem({
  id: 'dragon_scimitar', name: 'Dragon scimitar', examine: 'The legendary crimson blade with Sever special!',
  stackable: false, weightKg: 1.8, value: 100000, equipSlot: 'weapon', attackSpeed: 4, attackRange: 1,
  weaponStyle: 'scimitar', metalTier: 'dragon', equipMeshId: 'wpn_scimitar', colorHex: METAL_TIER_COLORS.dragon,
  reqLevels: { attack: 60 },
  specialAttack: { id: 'sever', name: 'Sever', energyCost: 55, accuracyMult: 1.25, damageMult: 1.15, hits: 1, disablesProtectionPvp: true },
  bonuses: { stabAtk: 8, slashAtk: 67, crushAtk: -2, slashDef: 1, meleeStr: 66 },
});
addItem({
  id: 'dragon_med_helm', name: 'Dragon med helm', examine: 'A gleaming dragon-forged helmet.',
  stackable: false, weightKg: 2.2, value: 100000, equipSlot: 'head', metalTier: 'dragon',
  equipMeshId: 'helm_med', colorHex: METAL_TIER_COLORS.dragon, reqLevels: { defence: 60 },
  bonuses: { magicAtk: -3, rangedAtk: -1, stabDef: 33, slashDef: 35, crushDef: 32, magicDef: -1, rangedDef: 34 },
});

// ============================================================================
// 7. RANGED WEAPONS, AMMO & LEATHER / D'HIDE ARMOUR
// ============================================================================
addItem({ id: 'shortbow', name: 'Shortbow', examine: 'Short but effective wooden bow.', stackable: false, weightKg: 1.0, value: 50, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7, weaponStyle: 'shortbow', metalTier: 'wood', equipMeshId: 'wpn_shortbow', colorHex: '#7A5430', bonuses: { rangedAtk: 8 } });
addItem({ id: 'oak_shortbow', name: 'Oak shortbow', examine: 'A sturdy oak shortbow.', stackable: false, weightKg: 1.0, value: 100, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7, weaponStyle: 'shortbow', metalTier: 'wood', equipMeshId: 'wpn_shortbow', colorHex: '#8E683C', reqLevels: { ranged: 5 }, bonuses: { rangedAtk: 14 } });
addItem({ id: 'willow_shortbow', name: 'Willow shortbow', examine: 'A flexible willow shortbow.', stackable: false, weightKg: 1.0, value: 200, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7, weaponStyle: 'shortbow', metalTier: 'wood', equipMeshId: 'wpn_shortbow', colorHex: '#635236', reqLevels: { ranged: 20 }, bonuses: { rangedAtk: 20 } });
addItem({ id: 'maple_shortbow', name: 'Maple shortbow', examine: 'A finely crafted maple shortbow.', stackable: false, weightKg: 1.0, value: 400, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7, weaponStyle: 'shortbow', metalTier: 'wood', equipMeshId: 'wpn_shortbow', colorHex: '#944C26', reqLevels: { ranged: 30 }, bonuses: { rangedAtk: 29 } });
addItem({
  id: 'magic_shortbow', name: 'Magic shortbow', examine: 'Humms with arcane power (Snapshot double-arrow special!).',
  stackable: false, weightKg: 1.0, value: 1600, equipSlot: 'weapon', twoHanded: true, attackSpeed: 4, attackRange: 7,
  weaponStyle: 'shortbow', metalTier: 'rune', equipMeshId: 'wpn_shortbow', colorHex: '#3B78A8', reqLevels: { ranged: 50 },
  specialAttack: { id: 'snapshot', name: 'Snapshot', energyCost: 55, accuracyMult: 1.43, damageMult: 1.0, hits: 2 },
  bonuses: { rangedAtk: 69 },
});
addItem({ id: 'longbow', name: 'Longbow', examine: 'A tall long-range wooden bow.', stackable: false, weightKg: 1.4, value: 80, equipSlot: 'weapon', twoHanded: true, attackSpeed: 6, attackRange: 10, weaponStyle: 'longbow', metalTier: 'wood', equipMeshId: 'wpn_longbow', colorHex: '#7A5430', bonuses: { rangedAtk: 8 } });
addItem({ id: 'oak_longbow', name: 'Oak longbow', examine: 'A sturdy oak longbow.', stackable: false, weightKg: 1.4, value: 160, equipSlot: 'weapon', twoHanded: true, attackSpeed: 6, attackRange: 10, weaponStyle: 'longbow', metalTier: 'wood', equipMeshId: 'wpn_longbow', colorHex: '#8E683C', reqLevels: { ranged: 5 }, bonuses: { rangedAtk: 14 } });
addItem({ id: 'willow_longbow', name: 'Willow longbow', examine: 'A flexible willow longbow.', stackable: false, weightKg: 1.4, value: 320, equipSlot: 'weapon', twoHanded: true, attackSpeed: 6, attackRange: 10, weaponStyle: 'longbow', metalTier: 'wood', equipMeshId: 'wpn_longbow', colorHex: '#635236', reqLevels: { ranged: 20 }, bonuses: { rangedAtk: 20 } });

addItem({ id: 'arrow_shaft', name: 'Arrow shaft', examine: 'Attach feathers to make headless arrows.', stackable: true, noteable: false, weightKg: 0, value: 1, colorHex: '#9E7848' });
addItem({ id: 'headless_arrow', name: 'Headless arrow', examine: 'Attach arrowtips to complete arrows.', stackable: true, noteable: false, weightKg: 0, value: 2, colorHex: '#DFD8C8' });

const ARROW_TIERS: readonly { prefix: string; label: string; tier: MetalTier; req: number; str: number; val: number }[] = [
  { prefix: 'bronze', label: 'Bronze', tier: 'bronze', req: 1, str: 7, val: 2 },
  { prefix: 'iron', label: 'Iron', tier: 'iron', req: 1, str: 10, val: 5 },
  { prefix: 'steel', label: 'Steel', tier: 'steel', req: 5, str: 16, val: 14 },
  { prefix: 'mithril', label: 'Mithril', tier: 'mithril', req: 20, str: 22, val: 36 },
  { prefix: 'adamant', label: 'Adamant', tier: 'adamant', req: 30, str: 31, val: 85 },
  { prefix: 'rune', label: 'Rune', tier: 'rune', req: 40, str: 49, val: 400 },
];
for (const a of ARROW_TIERS) {
  addItem({
    id: `${a.prefix}_arrow`, name: `${a.label} arrow`, examine: `${a.label}-tipped arrows for bows.`,
    stackable: true, noteable: false, weightKg: 0, value: a.val, equipSlot: 'ammo', metalTier: a.tier,
    colorHex: METAL_TIER_COLORS[a.tier], reqLevels: a.req > 1 ? { ranged: a.req } : undefined,
    bonuses: { rangedStr: a.str },
  });
}

// Leather & Green Dragonhide Armour
addItem({ id: 'leather_gloves', name: 'Leather gloves', examine: 'Keeps your hands warm and protected.', stackable: false, weightKg: 0.2, value: 6, equipSlot: 'hands', metalTier: 'leather', colorHex: METAL_TIER_COLORS.leather, bonuses: { stabDef: 1, slashDef: 2, crushDef: 1, rangedDef: 1 } });
addItem({ id: 'leather_boots', name: 'Leather boots', examine: 'Sturdy travelling boots.', stackable: false, weightKg: 0.4, value: 6, equipSlot: 'feet', metalTier: 'leather', colorHex: METAL_TIER_COLORS.leather, bonuses: { stabDef: 1, slashDef: 2, crushDef: 1 } });
addItem({ id: 'leather_cowl', name: 'Leather cowl', examine: 'A fitted archer\'s leather hood.', stackable: false, weightKg: 0.5, value: 24, equipSlot: 'head', metalTier: 'leather', equipMeshId: 'coif_leather', colorHex: METAL_TIER_COLORS.leather, bonuses: { rangedAtk: 1, stabDef: 2, slashDef: 3, crushDef: 2, magicDef: 1, rangedDef: 2 } });
addItem({ id: 'leather_vambraces', name: 'Leather vambraces', examine: 'Protects an archer\'s forearms.', stackable: false, weightKg: 0.3, value: 28, equipSlot: 'hands', metalTier: 'leather', colorHex: METAL_TIER_COLORS.leather, bonuses: { rangedAtk: 4, stabDef: 2, slashDef: 2, crushDef: 3, magicDef: 2, rangedDef: 2 } });
addItem({ id: 'leather_body', name: 'Leather body', examine: 'Light leather armour.', stackable: false, weightKg: 2.7, value: 21, equipSlot: 'body', metalTier: 'leather', equipMeshId: 'armor_chainbody', colorHex: METAL_TIER_COLORS.leather, bonuses: { rangedAtk: 2, stabDef: 7, slashDef: 9, crushDef: 10, magicDef: 4, rangedDef: 8 } });
addItem({ id: 'leather_chaps', name: 'Leather chaps', examine: 'Supple leather leg guards.', stackable: false, weightKg: 2.0, value: 20, equipSlot: 'legs', metalTier: 'leather', equipMeshId: 'armor_platelegs', colorHex: METAL_TIER_COLORS.leather, bonuses: { rangedAtk: 2, stabDef: 4, slashDef: 5, crushDef: 6, magicDef: 3, rangedDef: 5 } });
addItem({ id: 'hardleather_body', name: 'Hardleather body', examine: 'Stiffened leather chest armour.', stackable: false, weightKg: 3.1, value: 170, equipSlot: 'body', metalTier: 'hard_leather', equipMeshId: 'armor_chainbody', colorHex: METAL_TIER_COLORS.hard_leather, reqLevels: { defence: 10 }, bonuses: { rangedAtk: 3, stabDef: 13, slashDef: 16, crushDef: 18, magicDef: 6, rangedDef: 14 } });

addItem({ id: 'green_dhide_vambs', name: "Green d'hide vambs", examine: 'Made from genuine green dragonhide.', stackable: false, weightKg: 0.4, value: 2500, equipSlot: 'hands', metalTier: 'dhide_green', colorHex: METAL_TIER_COLORS.dhide_green, reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 8, magicAtk: -10, stabDef: 5, slashDef: 4, crushDef: 6, magicDef: 5, rangedDef: 5 } });
addItem({ id: 'green_dhide_chaps', name: "Green d'hide chaps", examine: 'Green dragonhide ranger chaps.', stackable: false, weightKg: 5.0, value: 3900, equipSlot: 'legs', metalTier: 'dhide_green', equipMeshId: 'armor_platelegs', colorHex: METAL_TIER_COLORS.dhide_green, reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 8, magicAtk: -10, stabDef: 22, slashDef: 18, crushDef: 25, magicDef: 14, rangedDef: 22 } });
addItem({ id: 'green_dhide_body', name: "Green d'hide body", examine: 'Iconic green dragonhide body armour.', stackable: false, weightKg: 6.8, value: 7800, equipSlot: 'body', metalTier: 'dhide_green', equipMeshId: 'armor_chainbody', colorHex: METAL_TIER_COLORS.dhide_green, reqLevels: { ranged: 40, defence: 40 }, bonuses: { rangedAtk: 15, magicAtk: -15, stabDef: 40, slashDef: 32, crushDef: 45, magicDef: 20, rangedDef: 40 } });

// ============================================================================
// 8. MAGIC STAVES, ROBES, PRAYER GEAR, AMULETS & CAPES
// ============================================================================
addItem({ id: 'wooden_staff', name: 'Staff', examine: 'A simple wizard\'s staff.', stackable: false, weightKg: 1.5, value: 15, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'wood', equipMeshId: 'wpn_staff', colorHex: '#6E4C2C', bonuses: { crushAtk: 5, magicAtk: 6, magicDef: 6, meleeStr: 2 } });
addItem({ id: 'staff_of_air', name: 'Staff of air', examine: 'Provides infinite Air runes when equipped.', stackable: false, weightKg: 1.5, value: 1500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'silver', equipMeshId: 'wpn_staff', colorHex: '#ECEFF2', infiniteRune: 'air_rune', bonuses: { slashAtk: -1, crushAtk: 7, magicAtk: 10, stabDef: 2, slashDef: 3, crushDef: 1, magicDef: 10, meleeStr: 3 } });
addItem({ id: 'staff_of_water', name: 'Staff of water', examine: 'Provides infinite Water runes when equipped.', stackable: false, weightKg: 1.5, value: 1500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'rune', equipMeshId: 'wpn_staff', colorHex: '#2882D4', infiniteRune: 'water_rune', bonuses: { slashAtk: -1, crushAtk: 7, magicAtk: 10, stabDef: 2, slashDef: 3, crushDef: 1, magicDef: 10, meleeStr: 3 } });
addItem({ id: 'staff_of_earth', name: 'Staff of earth', examine: 'Provides infinite Earth runes when equipped.', stackable: false, weightKg: 1.5, value: 1500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'bronze', equipMeshId: 'wpn_staff', colorHex: '#6B5032', infiniteRune: 'earth_rune', bonuses: { slashAtk: -1, crushAtk: 7, magicAtk: 10, stabDef: 2, slashDef: 3, crushDef: 1, magicDef: 10, meleeStr: 3 } });
addItem({ id: 'staff_of_fire', name: 'Staff of fire', examine: 'Provides infinite Fire runes when equipped.', stackable: false, weightKg: 1.5, value: 1500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'dragon', equipMeshId: 'wpn_staff', colorHex: '#E8541E', infiniteRune: 'fire_rune', bonuses: { slashAtk: -1, crushAtk: 7, magicAtk: 10, stabDef: 2, slashDef: 3, crushDef: 1, magicDef: 10, meleeStr: 3 } });

addItem({ id: 'wizard_hat', name: 'Wizard hat', examine: 'A classic pointed blue wizard hat.', stackable: false, weightKg: 0.3, value: 20, equipSlot: 'head', metalTier: 'wizard_blue', equipMeshId: 'hat_wizard', colorHex: METAL_TIER_COLORS.wizard_blue, bonuses: { magicAtk: 2, magicDef: 2 } });
addItem({ id: 'wizard_robe_top', name: 'Blue wizard robe', examine: 'Flowing robes of a trained mage.', stackable: false, weightKg: 0.9, value: 40, equipSlot: 'body', metalTier: 'wizard_blue', equipMeshId: 'robe_top', colorHex: METAL_TIER_COLORS.wizard_blue, bonuses: { magicAtk: 3, magicDef: 3 } });
addItem({ id: 'wizard_robe_bottom', name: 'Blue skirt', examine: 'Matches a blue wizard robe.', stackable: false, weightKg: 0.9, value: 30, equipSlot: 'legs', metalTier: 'wizard_blue', equipMeshId: 'armor_platelegs', colorHex: METAL_TIER_COLORS.wizard_blue, bonuses: { magicAtk: 2, magicDef: 2 } });
addItem({ id: 'black_wizard_hat', name: 'Black wizard hat', examine: 'Worn by the dark wizards south of Varrock.', stackable: false, weightKg: 0.3, value: 25, equipSlot: 'head', metalTier: 'wizard_black', equipMeshId: 'hat_wizard', colorHex: METAL_TIER_COLORS.wizard_black, bonuses: { magicAtk: 2, magicDef: 2 } });
addItem({ id: 'black_wizard_robe', name: 'Black robe', examine: 'Dark ominous wizard robes.', stackable: false, weightKg: 0.9, value: 45, equipSlot: 'body', metalTier: 'wizard_black', equipMeshId: 'robe_top', colorHex: METAL_TIER_COLORS.wizard_black, bonuses: { magicAtk: 3, magicDef: 3 } });
addItem({ id: 'monks_robe_top', name: "Monk's robe top", examine: 'Blessed robes granting generous Prayer bonus.', stackable: false, weightKg: 0.9, value: 40, equipSlot: 'body', metalTier: 'monk', equipMeshId: 'robe_top', colorHex: METAL_TIER_COLORS.monk, bonuses: { prayer: 6 } });
addItem({ id: 'monks_robe_bottom', name: "Monk's robe", examine: 'Blessed monk lower robes.', stackable: false, weightKg: 0.9, value: 35, equipSlot: 'legs', metalTier: 'monk', equipMeshId: 'armor_platelegs', colorHex: METAL_TIER_COLORS.monk, bonuses: { prayer: 5 } });
addItem({ id: 'chefs_hat', name: "Chef's hat", examine: 'Tall white pleated chef hat.', stackable: false, weightKg: 0.2, value: 12, equipSlot: 'head', equipMeshId: 'hat_chef', colorHex: '#F5F2EB' });

// Amulets, Rings & Capes
addItem({ id: 'amulet_of_accuracy', name: 'Amulet of accuracy', examine: 'Improves attack accuracy across all styles.', stackable: false, weightKg: 0.1, value: 900, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#D9A426', bonuses: { stabAtk: 4, slashAtk: 4, crushAtk: 4, magicAtk: 4, rangedAtk: 4 } });
addItem({ id: 'amulet_of_magic', name: 'Amulet of magic', examine: 'A sapphire amulet enchanted for mages.', stackable: false, weightKg: 0.1, value: 900, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#386CE0', bonuses: { magicAtk: 10 } });
addItem({ id: 'amulet_of_strength', name: 'Amulet of strength', examine: 'A ruby amulet granting formidable melee strength.', stackable: false, weightKg: 0.1, value: 2025, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#E02832', bonuses: { meleeStr: 10 } });
addItem({ id: 'amulet_of_power', name: 'Amulet of power', examine: 'A diamond amulet enhancing all combat stats and Prayer.', stackable: false, weightKg: 0.1, value: 3525, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#F5FBFF', bonuses: { stabAtk: 6, slashAtk: 6, crushAtk: 6, magicAtk: 6, rangedAtk: 6, stabDef: 6, slashDef: 6, crushDef: 6, magicDef: 6, rangedDef: 6, meleeStr: 6, prayer: 1 } });
addItem({ id: 'gold_ring', name: 'Gold ring', examine: 'A shiny band of gold.', stackable: false, weightKg: 0.05, value: 210, equipSlot: 'ring', metalTier: 'gold', colorHex: '#D9A426' });
addItem({ id: 'sapphire_ring', name: 'Sapphire ring', examine: 'A gold ring set with a blue sapphire.', stackable: false, weightKg: 0.05, value: 650, equipSlot: 'ring', metalTier: 'gold', colorHex: '#386CE0', bonuses: { magicDef: 2 } });

addItem({ id: 'red_cape', name: 'Red cape', examine: 'A classic flowing crimson cape.', stackable: false, weightKg: 0.4, value: 25, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#9E2222', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });
addItem({ id: 'blue_cape', name: 'Blue cape', examine: 'A flowing cobalt-blue adventurer cape.', stackable: false, weightKg: 0.4, value: 25, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#244C9C', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });
addItem({ id: 'black_cape', name: 'Black cape', examine: 'A sleek dark cloak.', stackable: false, weightKg: 0.4, value: 30, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#242328', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });

// ============================================================================
// 8B. STAGE 4 EXPANSION — TRIMMED (t)/(g), GOD ARMOUR, DRAGONHIDE, MYSTIC,
//     BOSS UNIQUES, CLUE SCROLLS, FEASTS, SUPER ENERGY, 23 SKILLCAPES & QUEST ITEMS!
// ============================================================================

// Trimmed (t) & Gold-Trimmed (g) Black / Adamant / Rune Armour Sets (24 items)
const TRIM_SETS: readonly {
  prefix: string; label: string; tier: MetalTier; reqDef: number; baseVal: number;
  helmDef: number; bodyDef: number; legsDef: number; shieldDef: number;
  tColor: string; gColor: string;
}[] = [
  { prefix: 'black', label: 'Black', tier: 'black', reqDef: 10, baseVal: 1400, helmDef: 12, bodyDef: 25, legsDef: 17, shieldDef: 15, tColor: '#2B3038', gColor: '#363226' },
  { prefix: 'adamant', label: 'Adamant', tier: 'adamant', reqDef: 30, baseVal: 6400, helmDef: 22, bodyDef: 65, legsDef: 36, shieldDef: 31, tColor: '#3E7A56', gColor: '#567844' },
  { prefix: 'rune', label: 'Rune', tier: 'rune', reqDef: 40, baseVal: 32000, helmDef: 32, bodyDef: 82, legsDef: 51, shieldDef: 44, tColor: '#4BA0C4', gColor: '#5C9BB0' },
];
for (const ts of TRIM_SETS) {
  for (const [trimKey, trimLabel, colorHex] of [['t', '(t)', ts.tColor], ['g', '(g)', ts.gColor]] as const) {
    addItem({
      id: `${ts.prefix}_full_helm_${trimKey}`, name: `${ts.label} full helm ${trimLabel}`,
      examine: `${ts.label} full helm adorned with ${trimKey === 'g' ? 'gleaming gold' : 'ornate'} trim.`,
      stackable: false, weightKg: 2.7, value: Math.round(ts.baseVal * 0.65), equipSlot: 'head', metalTier: ts.tier,
      equipMeshId: 'helm_full', colorHex, reqLevels: { defence: ts.reqDef },
      bonuses: { stabDef: ts.helmDef, slashDef: ts.helmDef + 1, crushDef: ts.helmDef - 1, rangedDef: ts.helmDef, magicDef: -1 },
    });
    addItem({
      id: `${ts.prefix}_platebody_${trimKey}`, name: `${ts.label} platebody ${trimLabel}`,
      examine: `${ts.label} platebody adorned with ${trimKey === 'g' ? 'gleaming gold' : 'ornate'} trim.`,
      stackable: false, weightKg: 9.9, value: Math.round(ts.baseVal * 1.4), equipSlot: 'body', metalTier: ts.tier,
      equipMeshId: 'armor_platebody', colorHex, reqLevels: { defence: ts.reqDef },
      bonuses: { stabDef: ts.bodyDef, slashDef: ts.bodyDef, crushDef: ts.bodyDef - 10, rangedDef: ts.bodyDef - 2, magicDef: -6 },
    });
    addItem({
      id: `${ts.prefix}_platelegs_${trimKey}`, name: `${ts.label} platelegs ${trimLabel}`,
      examine: `${ts.label} platelegs adorned with ${trimKey === 'g' ? 'gleaming gold' : 'ornate'} trim.`,
      stackable: false, weightKg: 9.0, value: Math.round(ts.baseVal * 1.0), equipSlot: 'legs', metalTier: ts.tier,
      equipMeshId: 'armor_platelegs', colorHex, reqLevels: { defence: ts.reqDef },
      bonuses: { stabDef: ts.legsDef, slashDef: ts.legsDef - 2, crushDef: ts.legsDef - 4, rangedDef: ts.legsDef - 2, magicDef: -4 },
    });
    addItem({
      id: `${ts.prefix}_kiteshield_${trimKey}`, name: `${ts.label} kiteshield ${trimLabel}`,
      examine: `${ts.label} kiteshield adorned with ${trimKey === 'g' ? 'gleaming gold' : 'ornate'} trim.`,
      stackable: false, weightKg: 5.4, value: Math.round(ts.baseVal * 0.9), equipSlot: 'shield', metalTier: ts.tier,
      equipMeshId: 'shield_kite', colorHex, reqLevels: { defence: ts.reqDef },
      bonuses: { stabDef: ts.shieldDef, slashDef: ts.shieldDef + 4, crushDef: ts.shieldDef + 2, rangedDef: ts.shieldDef + 2, magicDef: -1 },
    });
  }
}

// Saradomin / Zamorak / Guthix God Rune Armour Sets (12 items)
const GOD_SETS: readonly { prefix: string; label: string; colorHex: string; lore: string }[] = [
  { prefix: 'saradomin', label: 'Saradomin', colorHex: '#DCE8F5', lore: 'Blessed white-and-blue rune armour of Saradomin.' },
  { prefix: 'zamorak', label: 'Zamorak', colorHex: '#6E2528', lore: 'Crimson-trimmed rune armour of Zamorak.' },
  { prefix: 'guthix', label: 'Guthix', colorHex: '#2E6E46', lore: 'Emerald-trimmed rune armour of Guthix.' },
];
for (const gs of GOD_SETS) {
  addItem({ id: `${gs.prefix}_full_helm`, name: `${gs.label} full helm`, examine: gs.lore, stackable: false, weightKg: 2.7, value: 45000, equipSlot: 'head', metalTier: 'rune', equipMeshId: 'helm_full', colorHex: gs.colorHex, reqLevels: { defence: 40 }, bonuses: { stabDef: 32, slashDef: 33, crushDef: 31, rangedDef: 32, magicDef: -1, prayer: 1 } });
  addItem({ id: `${gs.prefix}_platebody`, name: `${gs.label} platebody`, examine: gs.lore, stackable: false, weightKg: 9.9, value: 85000, equipSlot: 'body', metalTier: 'rune', equipMeshId: 'armor_platebody', colorHex: gs.colorHex, reqLevels: { defence: 40 }, bonuses: { stabDef: 82, slashDef: 82, crushDef: 72, rangedDef: 80, magicDef: -6, prayer: 1 } });
  addItem({ id: `${gs.prefix}_platelegs`, name: `${gs.label} platelegs`, examine: gs.lore, stackable: false, weightKg: 9.0, value: 65000, equipSlot: 'legs', metalTier: 'rune', equipMeshId: 'armor_platelegs', colorHex: gs.colorHex, reqLevels: { defence: 40 }, bonuses: { stabDef: 51, slashDef: 49, crushDef: 47, rangedDef: 49, magicDef: -4, prayer: 1 } });
  addItem({ id: `${gs.prefix}_kiteshield`, name: `${gs.label} kiteshield`, examine: gs.lore, stackable: false, weightKg: 5.4, value: 55000, equipSlot: 'shield', metalTier: 'rune', equipMeshId: 'shield_kite', colorHex: gs.colorHex, reqLevels: { defence: 40 }, bonuses: { stabDef: 44, slashDef: 48, crushDef: 46, rangedDef: 46, magicDef: -1, prayer: 1 } });
}

// Blue & Red Dragonhide Armour (6 items)
addItem({ id: 'blue_dhide_vambs', name: "Blue d'hide vambs", examine: 'Supple blue dragonhide vambraces.', stackable: false, weightKg: 0.4, value: 4200, equipSlot: 'hands', metalTier: 'dhide_green', colorHex: '#24589C', reqLevels: { ranged: 50 }, bonuses: { rangedAtk: 9, magicAtk: -10, stabDef: 6, slashDef: 5, crushDef: 7, magicDef: 6, rangedDef: 6 } });
addItem({ id: 'blue_dhide_chaps', name: "Blue d'hide chaps", examine: 'Resilient blue dragonhide chaps.', stackable: false, weightKg: 5.0, value: 6200, equipSlot: 'legs', metalTier: 'dhide_green', equipMeshId: 'armor_platelegs', colorHex: '#24589C', reqLevels: { ranged: 50 }, bonuses: { rangedAtk: 11, magicAtk: -10, stabDef: 26, slashDef: 21, crushDef: 28, magicDef: 16, rangedDef: 25 } });
addItem({ id: 'blue_dhide_body', name: "Blue d'hide body", examine: 'Crafted from blue dragonhide.', stackable: false, weightKg: 6.8, value: 12000, equipSlot: 'body', metalTier: 'dhide_green', equipMeshId: 'armor_chainbody', colorHex: '#24589C', reqLevels: { ranged: 50, defence: 40 }, bonuses: { rangedAtk: 20, magicAtk: -15, stabDef: 45, slashDef: 37, crushDef: 50, magicDef: 30, rangedDef: 45 } });
addItem({ id: 'red_dhide_vambs', name: "Red d'hide vambs", examine: 'Fierce crimson dragonhide vambraces.', stackable: false, weightKg: 0.4, value: 6500, equipSlot: 'hands', metalTier: 'dragon', colorHex: '#8E2020', reqLevels: { ranged: 60 }, bonuses: { rangedAtk: 10, magicAtk: -10, stabDef: 7, slashDef: 6, crushDef: 8, magicDef: 7, rangedDef: 7 } });
addItem({ id: 'red_dhide_chaps', name: "Red d'hide chaps", examine: 'Reinforced red dragonhide chaps.', stackable: false, weightKg: 5.0, value: 9800, equipSlot: 'legs', metalTier: 'dragon', equipMeshId: 'armor_platelegs', colorHex: '#8E2020', reqLevels: { ranged: 60 }, bonuses: { rangedAtk: 14, magicAtk: -10, stabDef: 29, slashDef: 24, crushDef: 31, magicDef: 18, rangedDef: 28 } });
addItem({ id: 'red_dhide_body', name: "Red d'hide body", examine: 'Tough red dragonhide body armour.', stackable: false, weightKg: 6.8, value: 18000, equipSlot: 'body', metalTier: 'dragon', equipMeshId: 'armor_chainbody', colorHex: '#8E2020', reqLevels: { ranged: 60, defence: 40 }, bonuses: { rangedAtk: 25, magicAtk: -15, stabDef: 50, slashDef: 42, crushDef: 55, magicDef: 40, rangedDef: 50 } });

// Mystic Robes & Elemental Battlestaves (14 items)
addItem({ id: 'mystic_hat', name: 'Mystic hat', examine: 'Enchanted arcane hat woven with starlight thread.', stackable: false, weightKg: 0.4, value: 15000, equipSlot: 'head', metalTier: 'wizard_blue', equipMeshId: 'hat_wizard', colorHex: '#2E68C8', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 4, magicDef: 4 } });
addItem({ id: 'mystic_robe_top', name: 'Mystic robe top', examine: 'Shimmering enchanted mage robes.', stackable: false, weightKg: 1.0, value: 120000, equipSlot: 'body', metalTier: 'wizard_blue', equipMeshId: 'robe_top', colorHex: '#2E68C8', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 20, magicDef: 20 } });
addItem({ id: 'mystic_robe_bottom', name: 'Mystic robe bottom', examine: 'Shimmering enchanted mage skirt.', stackable: false, weightKg: 1.0, value: 80000, equipSlot: 'legs', metalTier: 'wizard_blue', equipMeshId: 'armor_platelegs', colorHex: '#2E68C8', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 15, magicDef: 15 } });
addItem({ id: 'mystic_gloves', name: 'Mystic gloves', examine: 'Enchanted mage gloves.', stackable: false, weightKg: 0.2, value: 10000, equipSlot: 'hands', metalTier: 'wizard_blue', colorHex: '#2E68C8', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 3, magicDef: 3 } });
addItem({ id: 'mystic_boots', name: 'Mystic boots', examine: 'Enchanted mage boots.', stackable: false, weightKg: 0.4, value: 10000, equipSlot: 'feet', metalTier: 'wizard_blue', colorHex: '#2E68C8', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 3, magicDef: 3 } });
addItem({ id: 'mystic_hat_dark', name: 'Mystic hat (dark)', examine: 'Black-and-crimson dark mystic hat.', stackable: false, weightKg: 0.4, value: 18000, equipSlot: 'head', metalTier: 'wizard_black', equipMeshId: 'hat_wizard', colorHex: '#261C22', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 4, magicDef: 4 } });
addItem({ id: 'mystic_robe_top_dark', name: 'Mystic robe top (dark)', examine: 'Dark mystic robes threaded with crimson.', stackable: false, weightKg: 1.0, value: 135000, equipSlot: 'body', metalTier: 'wizard_black', equipMeshId: 'robe_top', colorHex: '#261C22', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 20, magicDef: 20 } });
addItem({ id: 'mystic_robe_bottom_dark', name: 'Mystic robe bottom (dark)', examine: 'Dark mystic lower robes.', stackable: false, weightKg: 1.0, value: 90000, equipSlot: 'legs', metalTier: 'wizard_black', equipMeshId: 'armor_platelegs', colorHex: '#261C22', reqLevels: { magic: 40, defence: 20 }, bonuses: { magicAtk: 15, magicDef: 15 } });
addItem({ id: 'air_battlestaff', name: 'Air battlestaff', examine: 'A hardwood battlestaff surging with infinite Air runes.', stackable: false, weightKg: 2.0, value: 15500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'silver', equipMeshId: 'wpn_staff', colorHex: '#E0EAF4', infiniteRune: 'air_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 28, magicAtk: 10, magicDef: 10, meleeStr: 35 } });
addItem({ id: 'water_battlestaff', name: 'Water battlestaff', examine: 'A hardwood battlestaff surging with infinite Water runes.', stackable: false, weightKg: 2.0, value: 15500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'rune', equipMeshId: 'wpn_staff', colorHex: '#2A88D8', infiniteRune: 'water_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 28, magicAtk: 10, magicDef: 10, meleeStr: 35 } });
addItem({ id: 'earth_battlestaff', name: 'Earth battlestaff', examine: 'A hardwood battlestaff surging with infinite Earth runes.', stackable: false, weightKg: 2.0, value: 15500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'bronze', equipMeshId: 'wpn_staff', colorHex: '#7A5A32', infiniteRune: 'earth_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 28, magicAtk: 10, magicDef: 10, meleeStr: 35 } });
addItem({ id: 'fire_battlestaff', name: 'Fire battlestaff', examine: 'A hardwood battlestaff surging with infinite Fire runes.', stackable: false, weightKg: 2.0, value: 15500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'dragon', equipMeshId: 'wpn_staff', colorHex: '#E8541E', infiniteRune: 'fire_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 28, magicAtk: 10, magicDef: 10, meleeStr: 35 } });
addItem({ id: 'lava_battlestaff', name: 'Lava battlestaff', examine: 'Channels molten Earth and Fire magic.', stackable: false, weightKg: 2.0, value: 24000, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'dragon', equipMeshId: 'wpn_staff', colorHex: '#FF6A1A', infiniteRune: 'fire_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 30, magicAtk: 12, magicDef: 12, meleeStr: 38 } });
addItem({ id: 'mud_battlestaff', name: 'Mud battlestaff', examine: 'Channels flowing Water and Earth magic.', stackable: false, weightKg: 2.0, value: 24000, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'adamant', equipMeshId: 'wpn_staff', colorHex: '#5E6E4A', infiniteRune: 'water_rune', reqLevels: { attack: 30, magic: 30 }, bonuses: { crushAtk: 30, magicAtk: 12, magicDef: 12, meleeStr: 38 } });

// Iconic Quest/Boss Weapons, Keys, Amulets, Rings & God Capes (22 items)
addItem({ id: 'silverlight', name: 'Silverlight', examine: 'The legendary demon-slaying silver blade of Varrock!', stackable: false, tradeable: false, weightKg: 1.8, value: 500, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'longsword', metalTier: 'silver', equipMeshId: 'wpn_longsword', colorHex: '#E8F0F8', bonuses: { stabAtk: 12, slashAtk: 14, crushAtk: -2, meleeStr: 15 } });
addItem({ id: 'hill_giant_club', name: 'Hill giant club', examine: "Obor's colossal stone-studded two-handed smash club!", stackable: false, weightKg: 4.5, value: 85000, equipSlot: 'weapon', twoHanded: true, attackSpeed: 7, attackRange: 1, weaponStyle: 'two_handed', metalTier: 'rune', equipMeshId: 'wpn_2h', colorHex: '#7A6A52', reqLevels: { attack: 40 }, bonuses: { crushAtk: 65, meleeStr: 70 } });
addItem({ id: 'bryophytas_staff', name: "Bryophyta's staff", examine: 'A living moss-wrapped nature staff with 1/15 chance to save Nature runes!', stackable: false, weightKg: 2.0, value: 125000, equipSlot: 'weapon', attackSpeed: 5, attackRange: 1, weaponStyle: 'staff', metalTier: 'adamant', equipMeshId: 'wpn_staff', colorHex: '#3A8A3E', infiniteRune: 'nature_rune', reqLevels: { magic: 30, attack: 30 }, bonuses: { crushAtk: 32, magicAtk: 15, magicDef: 15, meleeStr: 36 } });
addItem({ id: 'bryophytas_essence', name: "Bryophyta's essence", examine: 'Pulsing verdant core dropped by the Moss Giant boss.', stackable: false, weightKg: 0.2, value: 95000, colorHex: '#48C458' });
addItem({ id: 'giant_key', name: 'Giant key', examine: 'Unlocks the rusty gate to Obor\'s Lair in Edgeville Dungeon.', stackable: false, tradeable: false, weightKg: 0.1, value: 50, colorHex: '#8C7A5B' });
addItem({ id: 'mossy_key', name: 'Mossy key', examine: 'Unlocks the overgrown gate to Bryophyta\'s Lair in Varrock Sewers.', stackable: false, tradeable: false, weightKg: 0.1, value: 50, colorHex: '#4A7C3F' });
addItem({ id: 'amulet_of_glory', name: 'Amulet of glory', examine: 'A dragonstone amulet radiating heroic power.', stackable: false, weightKg: 0.1, value: 17625, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#A64AC9', bonuses: { stabAtk: 10, slashAtk: 10, crushAtk: 10, magicAtk: 10, rangedAtk: 10, stabDef: 3, slashDef: 3, crushDef: 3, magicDef: 3, rangedDef: 3, meleeStr: 6, prayer: 3 } });
addItem({ id: 'amulet_of_defence', name: 'Amulet of defence', examine: 'An emerald amulet providing stalwart defensive protection.', stackable: false, weightKg: 0.1, value: 1275, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#2AA84C', bonuses: { stabDef: 7, slashDef: 7, crushDef: 7, magicDef: 7, rangedDef: 7 } });
addItem({ id: 'emerald_ring', name: 'Emerald ring', examine: 'A gold ring set with a sparkling emerald.', stackable: false, weightKg: 0.05, value: 1100, equipSlot: 'ring', metalTier: 'gold', colorHex: '#2AA84C' });
addItem({ id: 'ruby_ring', name: 'Ruby ring', examine: 'A gold ring set with a bright ruby.', stackable: false, weightKg: 0.05, value: 2025, equipSlot: 'ring', metalTier: 'gold', colorHex: '#E02832' });
addItem({ id: 'diamond_ring', name: 'Diamond ring', examine: 'A gold ring set with a gleaming diamond.', stackable: false, weightKg: 0.05, value: 3525, equipSlot: 'ring', metalTier: 'gold', colorHex: '#F5FBFF' });
addItem({ id: 'ring_of_wealth', name: 'Ring of wealth', examine: 'Enhances rare drop fortune and automatically collects coin drops!', stackable: false, weightKg: 0.05, value: 17625, equipSlot: 'ring', metalTier: 'gold', colorHex: '#E8B838', bonuses: { stabDef: 1, slashDef: 1, crushDef: 1 } });
addItem({ id: 'ring_of_recoil', name: 'Ring of recoil', examine: 'Reflects a portion of melee damage back onto attackers.', stackable: false, weightKg: 0.05, value: 1400, equipSlot: 'ring', metalTier: 'gold', colorHex: '#4888F0', bonuses: { magicDef: 2 } });
addItem({ id: 'ring_of_life', name: 'Ring of life', examine: 'Teleports you to safety if your Hitpoints drop perilously low.', stackable: false, weightKg: 0.05, value: 3800, equipSlot: 'ring', metalTier: 'gold', colorHex: '#EAF6FF', bonuses: { stabDef: 2, slashDef: 2, crushDef: 2 } });
addItem({ id: 'team_cape_blue', name: 'Team-1 cape', examine: 'A bright cobalt Wilderness clan cape.', stackable: false, weightKg: 0.4, value: 50, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#2260C4', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });
addItem({ id: 'team_cape_red', name: 'Team-2 cape', examine: 'A bold crimson Wilderness clan cape.', stackable: false, weightKg: 0.4, value: 50, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#C42222', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });
addItem({ id: 'team_cape_green', name: 'Team-3 cape', examine: 'A forest-green Wilderness clan cape.', stackable: false, weightKg: 0.4, value: 50, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#268C3B', bonuses: { stabDef: 1, slashDef: 1, crushDef: 2, magicDef: 1, rangedDef: 1 } });
addItem({ id: 'god_cape_saradomin', name: 'Saradomin cape', examine: 'Imbued with the radiant power of the Mage Arena.', stackable: false, tradeable: false, weightKg: 0.4, value: 12000, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#2258C8', reqLevels: { magic: 60 }, bonuses: { magicAtk: 10, magicDef: 10 } });
addItem({ id: 'god_cape_zamorak', name: 'Zamorak cape', examine: 'Imbued with the fiery power of the Mage Arena.', stackable: false, tradeable: false, weightKg: 0.4, value: 12000, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#B81C1C', reqLevels: { magic: 60 }, bonuses: { magicAtk: 10, magicDef: 10 } });
addItem({ id: 'god_cape_guthix', name: 'Guthix cape', examine: 'Imbued with the balanced power of the Mage Arena.', stackable: false, tradeable: false, weightKg: 0.4, value: 12000, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#227C3A', reqLevels: { magic: 60 }, bonuses: { magicAtk: 10, magicDef: 10 } });

// Treasure Trails: Clue Scrolls, Spade & Unique Fashion Rewards (9 items)
addItem({ id: 'clue_scroll_beginner', name: 'Clue scroll (beginner)', examine: 'A mysterious parchment leading to buried Gielinor treasure!', stackable: false, tradeable: false, weightKg: 0.05, value: 25, colorHex: '#DFC994' });
addItem({ id: 'reward_casket_beginner', name: 'Reward casket (beginner)', examine: 'Open this gilded casket to claim your Treasure Trail loot!', stackable: false, tradeable: false, weightKg: 1.0, value: 100, colorHex: '#D9A426' });
addItem({ id: 'spade', name: 'Spade', examine: 'Essential for digging up Clue Scroll treasure!', stackable: false, weightKg: 1.8, value: 3, colorHex: '#7A6854' });
addItem({ id: 'mole_slippers', name: 'Mole slippers', examine: 'Ridiculously cosy giant-mole house slippers.', stackable: false, weightKg: 0.3, value: 45000, equipSlot: 'feet', colorHex: '#9A887A', bonuses: { stabDef: 1, slashDef: 1, crushDef: 1 } });
addItem({ id: 'shoulder_parrot', name: 'Shoulder parrot', examine: 'Squawk! Pieces of eight!', stackable: false, weightKg: 0.5, value: 55000, equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: '#2EA84A', bonuses: { prayer: 1 } });
addItem({ id: 'demon_feet', name: 'Demon feet', examine: 'Warm clawed demonic slippers.', stackable: false, weightKg: 0.4, value: 35000, equipSlot: 'feet', colorHex: '#A62222', bonuses: { meleeStr: 1 } });
addItem({ id: 'sandwich_lady_hat', name: 'Sandwich lady hat', examine: 'Freshly baked Treasure Trail headwear.', stackable: false, weightKg: 0.2, value: 22000, equipSlot: 'head', equipMeshId: 'hat_chef', colorHex: '#F2E8D2' });
addItem({ id: 'monk_robe_top_t', name: "Monk's robe top (t)", examine: 'Gold-trimmed holy monk robes.', stackable: false, weightKg: 0.9, value: 38000, equipSlot: 'body', metalTier: 'monk', equipMeshId: 'robe_top', colorHex: '#8E6A3A', bonuses: { prayer: 6 } });
addItem({ id: 'monk_robe_bottom_t', name: "Monk's robe (t)", examine: 'Gold-trimmed lower monk robes.', stackable: false, weightKg: 0.9, value: 32000, equipSlot: 'legs', metalTier: 'monk', equipMeshId: 'armor_platelegs', colorHex: '#8E6A3A', bonuses: { prayer: 5 } });

// Runecrafting Talismans for All 5 F2P Altars (4 new + existing air_talisman!)
addItem({ id: 'water_talisman', name: 'Water talisman', examine: 'Grants entry into the Water Altar in Lumbridge Swamp.', stackable: false, weightKg: 0.1, value: 50, colorHex: '#328CE0' });
addItem({ id: 'earth_talisman', name: 'Earth talisman', examine: 'Grants entry into the Earth Altar east of Varrock.', stackable: false, weightKg: 0.1, value: 50, colorHex: '#8C6A3E' });
addItem({ id: 'fire_talisman', name: 'Fire talisman', examine: 'Grants entry into the Fire Altar near Al Kharid Duel Arena.', stackable: false, weightKg: 0.1, value: 50, colorHex: '#E84A1E' });
addItem({ id: 'body_talisman', name: 'Body talisman', examine: 'Grants entry into the Body Altar near Barbarian Village.', stackable: false, weightKg: 0.1, value: 50, colorHex: '#C2B290' });

// Classic Multi-Bite Pies, Pizzas, Stews & Produce (14 items)
addItem({ id: 'half_meat_pie', name: 'Half a meat pie', examine: 'Half of a hearty savoury meat pie.', stackable: false, weightKg: 0.4, value: 12, colorHex: '#B87A40', healAmount: 6 });
addItem({ id: 'meat_pie', name: 'Meat pie', examine: 'A piping hot golden meat pie (heals 6 twice!).', stackable: false, weightKg: 0.8, value: 24, colorHex: '#C48442', healAmount: 6, edibleNextItemId: 'half_meat_pie' });
addItem({ id: 'half_apple_pie', name: 'Half an apple pie', examine: 'Sweet spiced apple pie slice.', stackable: false, weightKg: 0.4, value: 16, colorHex: '#D89E54', healAmount: 7 });
addItem({ id: 'apple_pie', name: 'Apple pie', examine: 'Delicious baked apple pie (heals 7 twice!).', stackable: false, weightKg: 0.8, value: 32, colorHex: '#E0A858', healAmount: 7, edibleNextItemId: 'half_apple_pie' });
addItem({ id: 'half_plain_pizza', name: '1/2 plain pizza', examine: 'Half a cheesy tomato pizza.', stackable: false, weightKg: 0.5, value: 25, colorHex: '#D86A36', healAmount: 7 });
addItem({ id: 'plain_pizza', name: 'Plain pizza', examine: 'Crispy baked cheese pizza (heals 7 twice!).', stackable: false, weightKg: 1.0, value: 50, colorHex: '#E0723A', healAmount: 7, edibleNextItemId: 'half_plain_pizza' });
addItem({ id: 'half_anchovy_pizza', name: '1/2 anchovy pizza', examine: 'Half a savoury anchovy pizza (top F2P combo food!).', stackable: false, weightKg: 0.5, value: 120, colorHex: '#C85630', healAmount: 9 });
addItem({ id: 'anchovy_pizza', name: 'Anchovy pizza', examine: 'Top-tier F2P food healing 9 Hitpoints twice (18 total!).', stackable: false, weightKg: 1.0, value: 240, colorHex: '#D45C34', healAmount: 9, edibleNextItemId: 'half_anchovy_pizza' });
addItem({ id: 'stew', name: 'Stew', examine: 'A steaming bowl of hearty Lumbridge stew.', stackable: false, weightKg: 0.9, value: 20, colorHex: '#7A4A28', healAmount: 11 });
addItem({ id: 'curry', name: 'Curry', examine: 'Fiery spiced Al Kharid curry!', stackable: false, weightKg: 0.9, value: 65, colorHex: '#C86E22', healAmount: 19 });
addItem({ id: 'banana', name: 'Banana', examine: 'Picked fresh on Karamja Island.', stackable: false, weightKg: 0.2, value: 2, colorHex: '#E8D238', healAmount: 2 });
addItem({ id: 'karamjan_rum', name: 'Karamjan rum', examine: 'Strong tropical rum brewed on Musa Point.', stackable: false, weightKg: 0.6, value: 30, colorHex: '#9C3E22', healAmount: 5 });
addItem({ id: 'cabbage', name: 'Cabbage', examine: 'Yuck. At least it restores a bit of Hitpoints.', stackable: false, weightKg: 0.3, value: 1, colorHex: '#5A9E3C', healAmount: 1 });
addItem({ id: 'onion', name: 'Onion', examine: 'Makes adventurers weep.', stackable: false, weightKg: 0.2, value: 2, colorHex: '#D4B87A' });

// Super Energy & Antifire Potions (8 items)
addItem({ id: 'super_energy_1', name: 'Super energy(1)', examine: '1 dose of Super Energy potion (+20% Run Energy).', stackable: false, weightKg: 0.2, value: 160, colorHex: '#C84AA8', potionEffect: { stat: 'run_energy', energyRestore: 2000, nextItemId: 'vial' } });
addItem({ id: 'super_energy_2', name: 'Super energy(2)', examine: '2 doses of Super Energy potion.', stackable: false, weightKg: 0.3, value: 320, colorHex: '#C84AA8', potionEffect: { stat: 'run_energy', energyRestore: 2000, nextItemId: 'super_energy_1' } });
addItem({ id: 'super_energy_3', name: 'Super energy(3)', examine: '3 doses of Super Energy potion.', stackable: false, weightKg: 0.4, value: 480, colorHex: '#C84AA8', potionEffect: { stat: 'run_energy', energyRestore: 2000, nextItemId: 'super_energy_2' } });
addItem({ id: 'super_energy_4', name: 'Super energy(4)', examine: '4 doses of Super Energy potion.', stackable: false, weightKg: 0.5, value: 640, colorHex: '#C84AA8', potionEffect: { stat: 'run_energy', energyRestore: 2000, nextItemId: 'super_energy_3' } });
addItem({ id: 'antifire_potion_1', name: 'Antifire potion(1)', examine: '1 dose of protective Antifire potion against dragonfire.', stackable: false, weightKg: 0.2, value: 220, colorHex: '#9C32C8', potionEffect: { stat: 'defence', flatBoost: 4, pctBoost: 0.1, nextItemId: 'vial' } });
addItem({ id: 'antifire_potion_2', name: 'Antifire potion(2)', examine: '2 doses of Antifire potion.', stackable: false, weightKg: 0.3, value: 440, colorHex: '#9C32C8', potionEffect: { stat: 'defence', flatBoost: 4, pctBoost: 0.1, nextItemId: 'antifire_potion_1' } });
addItem({ id: 'antifire_potion_3', name: 'Antifire potion(3)', examine: '3 doses of Antifire potion.', stackable: false, weightKg: 0.4, value: 660, colorHex: '#9C32C8', potionEffect: { stat: 'defence', flatBoost: 4, pctBoost: 0.1, nextItemId: 'antifire_potion_2' } });
addItem({ id: 'antifire_potion_4', name: 'Antifire potion(4)', examine: '4 doses of Antifire potion.', stackable: false, weightKg: 0.5, value: 880, colorHex: '#9C32C8', potionEffect: { stat: 'defence', flatBoost: 4, pctBoost: 0.1, nextItemId: 'antifire_potion_3' } });

// All 23 Authentic Level-99 Skillcapes (23 items!)
const SKILLCAPES: readonly { skill: SkillId | string; id: string; name: string; colorHex: string }[] = [
  { skill: 'attack', id: 'attack_cape', name: 'Attack cape', colorHex: '#8E1E1E' },
  { skill: 'strength', id: 'strength_cape', name: 'Strength cape', colorHex: '#287A3E' },
  { skill: 'defence', id: 'defence_cape', name: 'Defence cape', colorHex: '#6898D8' },
  { skill: 'hitpoints', id: 'hitpoints_cape', name: 'Hitpoints cape', colorHex: '#E8E4DC' },
  { skill: 'ranged', id: 'ranged_cape', name: 'Ranging cape', colorHex: '#3B6E3A' },
  { skill: 'prayer', id: 'prayer_cape', name: 'Prayer cape', colorHex: '#ECEAE2' },
  { skill: 'magic', id: 'magic_cape', name: 'Magic cape', colorHex: '#2C4CA8' },
  { skill: 'cooking', id: 'cooking_cape', name: 'Cooking cape', colorHex: '#5C2C78' },
  { skill: 'woodcutting', id: 'woodcutting_cape', name: 'Woodcutting cape', colorHex: '#6E5232' },
  { skill: 'fletching', id: 'fletching_cape', name: 'Fletching cape', colorHex: '#1E6868' },
  { skill: 'fishing', id: 'fishing_cape', name: 'Fishing cape', colorHex: '#4888B8' },
  { skill: 'firemaking', id: 'firemaking_cape', name: 'Firemaking cape', colorHex: '#D8681E' },
  { skill: 'crafting', id: 'crafting_cape', name: 'Crafting cape', colorHex: '#8E6842' },
  { skill: 'smithing', id: 'smithing_cape', name: 'Smithing cape', colorHex: '#5A5E64' },
  { skill: 'mining', id: 'mining_cape', name: 'Mining cape', colorHex: '#68707A' },
  { skill: 'herblore', id: 'herblore_cape', name: 'Herblore cape', colorHex: '#247A38' },
  { skill: 'agility', id: 'agility_cape', name: 'Agility cape', colorHex: '#2E3C7A' },
  { skill: 'thieving', id: 'thieving_cape', name: 'Thieving cape', colorHex: '#4A2848' },
  { skill: 'slayer', id: 'slayer_cape', name: 'Slayer cape', colorHex: '#1E1D22' },
  { skill: 'farming', id: 'farming_cape', name: 'Farming cape', colorHex: '#4A8A32' },
  { skill: 'runecraft', id: 'runecraft_cape', name: 'Runecraft cape', colorHex: '#D8C89E' },
  { skill: 'hunter', id: 'hunter_cape', name: 'Hunter cape', colorHex: '#7A6848' },
  { skill: 'construction', id: 'construction_cape', name: 'Construct. cape', colorHex: '#C8A874' },
];
for (const sc of SKILLCAPES) {
  addItem({
    id: sc.id, name: sc.name,
    examine: `Awarded only to true masters who have reached Level 99.`,
    stackable: false, tradeable: false, weightKg: 0.4, value: 99000,
    equipSlot: 'cape', equipMeshId: 'cape_classic', colorHex: sc.colorHex,
    bonuses: { stabDef: 9, slashDef: 9, crushDef: 9, magicDef: 9, rangedDef: 9, prayer: 4 },
  });
}

// All 6 New Classic F2P Quest Items (19 items)
// Imp Catcher (4 Beads)
addItem({ id: 'red_bead', name: 'Red bead', examine: 'A glossy scarlet magical bead stolen by imps.', stackable: false, weightKg: 0.05, value: 15, colorHex: '#D82626' });
addItem({ id: 'yellow_bead', name: 'Yellow bead', examine: 'A sunny golden magical bead stolen by imps.', stackable: false, weightKg: 0.05, value: 15, colorHex: '#E8C826' });
addItem({ id: 'black_bead', name: 'Black bead', examine: 'An obsidian magical bead stolen by imps.', stackable: false, weightKg: 0.05, value: 15, colorHex: '#202026' });
addItem({ id: 'white_bead', name: 'White bead', examine: 'A pearlescent white magical bead stolen by imps.', stackable: false, weightKg: 0.05, value: 15, colorHex: '#F2F4F8' });
// Demon Slayer (3 Silverlight Keys)
addItem({ id: 'silverlight_key_prysin', name: 'Silverlight key (Sir Prysin)', examine: 'Retrieved from the Varrock Palace drain.', stackable: false, tradeable: false, weightKg: 0.1, value: 1, colorHex: '#C8D0D8' });
addItem({ id: 'silverlight_key_rovin', name: 'Silverlight key (Captain Rovin)', examine: 'Entrusted by Captain Rovin atop Varrock Palace.', stackable: false, tradeable: false, weightKg: 0.1, value: 1, colorHex: '#C8D0D8' });
addItem({ id: 'silverlight_key_traiborn', name: 'Silverlight key (Wizard Traiborn)', examine: 'Conjured after feeding Wizard Traiborn 25 bones.', stackable: false, tradeable: false, weightKg: 0.1, value: 1, colorHex: '#C8D0D8' });
// Dragon Slayer (Crandor Map Pieces + Ship Repair Materials)
addItem({ id: 'crandor_map_melzar', name: "Map part (Melzar's Maze)", examine: 'A torn map fragment won inside Melzar\'s Maze.', stackable: false, tradeable: false, weightKg: 0.05, value: 1, colorHex: '#D8C292' });
addItem({ id: 'crandor_map_thalzar', name: 'Map part (Oracle)', examine: 'A torn map fragment unlocked beneath Ice Mountain.', stackable: false, tradeable: false, weightKg: 0.05, value: 1, colorHex: '#D8C292' });
addItem({ id: 'crandor_map_lozar', name: 'Map part (Wormbrain)', examine: 'A torn map fragment bought from Wormbrain in Port Sarim Jail.', stackable: false, tradeable: false, weightKg: 0.05, value: 1, colorHex: '#D8C292' });
addItem({ id: 'crandor_map', name: 'Crandor map', examine: 'Charts the treacherous sea route to Elvarg\'s volcanic island!', stackable: false, tradeable: false, weightKg: 0.1, value: 1, colorHex: '#E0CA96' });
addItem({ id: 'plank', name: 'Plank', examine: 'Sturdy timber plank used to repair the Lady Lumbridge.', stackable: false, weightKg: 0.8, value: 100, colorHex: '#A87A48' });
addItem({ id: 'steel_nails', name: 'Steel nails', examine: 'Strong forged steel nails for shipbuilding.', stackable: true, noteable: false, weightKg: 0, value: 10, colorHex: '#8E98A4' });
// Ernest the Chicken (3 Machine Parts + Fish Food)
addItem({ id: 'oil_can', name: 'Oil can', examine: 'Found in the Draynor Manor basement lever puzzle.', stackable: false, tradeable: false, weightKg: 0.4, value: 5, colorHex: '#9A8E78' });
addItem({ id: 'rubber_tube', name: 'Rubber tube', examine: 'Guarded by a skeleton inside Draynor Manor.', stackable: false, tradeable: false, weightKg: 0.2, value: 5, colorHex: '#3A3A3E' });
addItem({ id: 'pressure_gauge', name: 'Pressure gauge', examine: 'Retrieved from the piranha-infested Draynor Manor fountain.', stackable: false, tradeable: false, weightKg: 0.4, value: 5, colorHex: '#C8A448' });
addItem({ id: 'fish_food', name: 'Fish food', examine: 'Standard Draynor Manor pond fish flakes.', stackable: false, weightKg: 0.1, value: 2, colorHex: '#B89A68' });
addItem({ id: 'poisoned_fish_food', name: 'Poisoned fish food', examine: 'Will clear the piranhas from the Draynor Manor fountain.', stackable: false, tradeable: false, weightKg: 0.1, value: 2, colorHex: '#689C3A' });
// Romeo & Juliet (Cadava Berries, Potion & Message)
addItem({ id: 'cadava_berries', name: 'Cadava berries', examine: 'Dark purple berries picked south-east of Varrock.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#5E2468' });
addItem({ id: 'cadava_potion', name: 'Cadava potion', examine: 'Brewed by the Varrock Apothecary to mimic deep slumber.', stackable: false, tradeable: false, weightKg: 0.3, value: 10, colorHex: '#7A3288' });
addItem({ id: 'juliets_message', name: 'Message', examine: 'A heartfelt letter from Juliet to Romeo.', stackable: false, tradeable: false, weightKg: 0.05, value: 1, colorHex: '#EFE4C8' });

// Build finalized Item Registry with sequential base numericIds (1..N) + auto-registered F2P expansion (501..)!
const BASE_ITEMS: ItemDef[] = RAW_ITEMS.map((raw, idx) => ({
  ...raw,
  numericId: idx + 1,
  metalTier: raw.metalTier ?? 'none',
  tradeable: raw.tradeable ?? true,
  noteable: raw.noteable ?? !raw.stackable,
  highAlch: Math.floor(raw.value * 0.6),
  lowAlch: Math.floor(raw.value * 0.4),
}));

export const ITEMS_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  BASE_ITEMS.map((item) => [item.id, item])
);

// Merge all F2P + Wave 4 free bonus + Wave 6 endgame expansion items & apply authentic patches before sealing ALL_ITEMS & numeric index
registerF2pItemExpansion(ITEMS_BY_ID);
registerBonusItemExpansion(ITEMS_BY_ID);
registerWave6ItemExpansion(ITEMS_BY_ID);

export const ALL_ITEMS: readonly ItemDef[] = Object.values(ITEMS_BY_ID);

export const ITEMS_BY_NUMERIC_ID: Map<number, ItemDef> = new Map(
  ALL_ITEMS.map((item) => [item.numericId, item])
);

export function getItem(id: string): ItemDef | undefined {
  return ITEMS_BY_ID[id];
}

export function getItemByNumericId(numericId: number): ItemDef | undefined {
  return ITEMS_BY_NUMERIC_ID.get(numericId);
}

export function sumEquipmentBonuses(equippedItemIds: Iterable<string | undefined>): ItemBonuses {
  const total: ItemBonuses = { ...EMPTY_BONUSES };
  for (const id of equippedItemIds) {
    if (!id) continue;
    const b = ITEMS_BY_ID[id]?.bonuses;
    if (!b) continue;
    total.stabAtk += b.stabAtk ?? 0;
    total.slashAtk += b.slashAtk ?? 0;
    total.crushAtk += b.crushAtk ?? 0;
    total.magicAtk += b.magicAtk ?? 0;
    total.rangedAtk += b.rangedAtk ?? 0;
    total.stabDef += b.stabDef ?? 0;
    total.slashDef += b.slashDef ?? 0;
    total.crushDef += b.crushDef ?? 0;
    total.magicDef += b.magicDef ?? 0;
    total.rangedDef += b.rangedDef ?? 0;
    total.meleeStr += b.meleeStr ?? 0;
    total.rangedStr += b.rangedStr ?? 0;
    total.magicDmgPct += b.magicDmgPct ?? 0;
    total.prayer += b.prayer ?? 0;
  }
  return total;
}

// ============================================================================
// 9. AUTHENTIC SKILLING RECIPES & GATHERING TABLES
// ============================================================================

export interface WoodcuttingTreeDef {
  id: 'regular' | 'oak' | 'willow' | 'maple' | 'yew' | 'dead' | 'evergreen';
  name: string;
  reqLevel: number;
  xp: number;
  low: number;
  high: number;
  depleteChance: number; // 1.0 for regular, 0.125 for oak/willow/maple/yew
  respawnTicks: number;
  logItemId: string;
}

export const WOODCUTTING_TREES: Record<string, WoodcuttingTreeDef> = {
  regular: { id: 'regular', name: 'Tree', reqLevel: 1, xp: 25.0, low: 64, high: 200, depleteChance: 1.0, respawnTicks: 15, logItemId: 'logs' },
  oak: { id: 'oak', name: 'Oak', reqLevel: 15, xp: 37.5, low: 32, high: 100, depleteChance: 0.125, respawnTicks: 14, logItemId: 'oak_logs' },
  willow: { id: 'willow', name: 'Willow', reqLevel: 30, xp: 67.5, low: 16, high: 50, depleteChance: 0.125, respawnTicks: 14, logItemId: 'willow_logs' },
  yew: { id: 'yew', name: 'Yew', reqLevel: 60, xp: 175.0, low: 8, high: 25, depleteChance: 0.125, respawnTicks: 100, logItemId: 'yew_logs' },
  ...F2P_EXTRA_WOODCUTTING_TREES,
  maple: { ...F2P_EXTRA_WOODCUTTING_TREES.maple, id: 'maple' },
};

export interface MiningRockDef {
  id: string;
  name: string;
  prospectText: string;
  reqLevel: number;
  xp: number;
  low: number;
  high: number;
  respawnTicks: number; // 0 = never depletes (Rune essence)
  oreItemId: string;
}

export const MINING_ROCKS: Record<string, MiningRockDef> = {
  rune_essence: { id: 'rune_essence', name: 'Rune Essence', prospectText: 'This rock contains rune essence.', reqLevel: 1, xp: 5.0, low: 255, high: 255, respawnTicks: 0, oreItemId: 'rune_essence' },
  copper: { id: 'copper', name: 'Copper rocks', prospectText: 'This rock contains copper.', reqLevel: 1, xp: 17.5, low: 96, high: 249, respawnTicks: 4, oreItemId: 'copper_ore' },
  tin: { id: 'tin', name: 'Tin rocks', prospectText: 'This rock contains tin.', reqLevel: 1, xp: 17.5, low: 96, high: 249, respawnTicks: 4, oreItemId: 'tin_ore' },
  iron: { id: 'iron', name: 'Iron rocks', prospectText: 'This rock contains iron.', reqLevel: 15, xp: 35.0, low: 96, high: 249, respawnTicks: 9, oreItemId: 'iron_ore' },
  silver: { id: 'silver', name: 'Silver rocks', prospectText: 'This rock contains silver.', reqLevel: 20, xp: 40.0, low: 25, high: 200, respawnTicks: 100, oreItemId: 'silver_ore' },
  coal: { id: 'coal', name: 'Coal rocks', prospectText: 'This rock contains coal.', reqLevel: 30, xp: 50.0, low: 16, high: 100, respawnTicks: 50, oreItemId: 'coal' },
  gold: { id: 'gold', name: 'Gold rocks', prospectText: 'This rock contains gold.', reqLevel: 35, xp: 65.0, low: 7, high: 75, respawnTicks: 100, oreItemId: 'gold_ore' },
  mithril: { id: 'mithril', name: 'Mithril rocks', prospectText: 'This rock contains mithril.', reqLevel: 40, xp: 80.0, low: 4, high: 50, respawnTicks: 200, oreItemId: 'mithril_ore' },
  adamant: { id: 'adamant', name: 'Adamantite rocks', prospectText: 'This rock contains adamantite.', reqLevel: 45, xp: 95.0, low: 2, high: 25, respawnTicks: 400, oreItemId: 'adamantite_ore' },
  runite: { id: 'runite', name: 'Runite rocks', prospectText: 'This rock contains runite.', reqLevel: 50, xp: 125.0, low: 1, high: 15, respawnTicks: 600, oreItemId: 'runite_ore' },
  ...F2P_EXTRA_MINING_ROCKS,
};

export interface FishingCatchDef {
  itemId: string;
  reqLevel: number;
  xp: number;
  low: number;
  high: number;
}

export interface FishingMethodDef {
  id: 'net' | 'bait' | 'lure' | 'cage' | 'harpoon';
  action: string;
  toolItemId: string;
  baitItemId?: string;
  animId: 'fish_net' | 'fish_rod';
  catches: readonly FishingCatchDef[]; // Ordered highest-level first!
}

export const FISHING_METHODS: Record<string, FishingMethodDef> = {
  net: {
    id: 'net', action: 'Net', toolItemId: 'small_fishing_net', animId: 'fish_net',
    catches: [
      { itemId: 'raw_anchovies', reqLevel: 15, xp: 40.0, low: 24, high: 128 },
      { itemId: 'raw_shrimps', reqLevel: 1, xp: 10.0, low: 48, high: 256 },
    ],
  },
  bait: {
    id: 'bait', action: 'Bait', toolItemId: 'fishing_rod', baitItemId: 'fishing_bait', animId: 'fish_rod',
    catches: [
      { itemId: 'raw_herring', reqLevel: 10, xp: 30.0, low: 24, high: 128 },
      { itemId: 'raw_sardine', reqLevel: 5, xp: 20.0, low: 32, high: 192 },
    ],
  },
  lure: {
    id: 'lure', action: 'Lure', toolItemId: 'fly_fishing_rod', baitItemId: 'feather', animId: 'fish_rod',
    catches: [
      { itemId: 'raw_salmon', reqLevel: 30, xp: 70.0, low: 16, high: 96 },
      { itemId: 'raw_trout', reqLevel: 20, xp: 50.0, low: 32, high: 192 },
    ],
  },
  cage: {
    id: 'cage', action: 'Cage', toolItemId: 'lobster_pot', animId: 'fish_net',
    catches: [{ itemId: 'raw_lobster', reqLevel: 40, xp: 90.0, low: 6, high: 95 }],
  },
  harpoon: {
    id: 'harpoon', action: 'Harpoon', toolItemId: 'harpoon', animId: 'fish_rod',
    catches: [
      { itemId: 'raw_swordfish', reqLevel: 50, xp: 100.0, low: 4, high: 48 },
      { itemId: 'raw_tuna', reqLevel: 35, xp: 80.0, low: 8, high: 64 },
    ],
  },
  ...F2P_EXTRA_FISHING_METHODS,
};

export interface CookingRecipe {
  id: string;
  rawItemId: string;
  cookedItemId: string;
  burntItemId: string;
  reqLevel: number;
  xp: number;
  noBurnFire: number;
  noBurnRange: number;
  rangeOnly?: boolean;
}

export const COOKING_RECIPES: readonly CookingRecipe[] = [
  { id: 'cook_shrimps', rawItemId: 'raw_shrimps', cookedItemId: 'shrimps', burntItemId: 'burnt_shrimps', reqLevel: 1, xp: 30.0, noBurnFire: 34, noBurnRange: 33 },
  { id: 'cook_chicken', rawItemId: 'raw_chicken', cookedItemId: 'cooked_chicken', burntItemId: 'burnt_meat', reqLevel: 1, xp: 30.0, noBurnFire: 34, noBurnRange: 31 },
  { id: 'cook_beef', rawItemId: 'raw_beef', cookedItemId: 'cooked_meat', burntItemId: 'burnt_meat', reqLevel: 1, xp: 30.0, noBurnFire: 34, noBurnRange: 31 },
  { id: 'cook_rat_meat', rawItemId: 'raw_rat_meat', cookedItemId: 'cooked_meat', burntItemId: 'burnt_meat', reqLevel: 1, xp: 30.0, noBurnFire: 34, noBurnRange: 31 },
  { id: 'cook_bread', rawItemId: 'bread_dough', cookedItemId: 'bread', burntItemId: 'burnt_bread', reqLevel: 1, xp: 40.0, noBurnFire: 99, noBurnRange: 34, rangeOnly: true },
  { id: 'cook_sardine', rawItemId: 'raw_sardine', cookedItemId: 'sardine', burntItemId: 'burnt_anchovies', reqLevel: 1, xp: 40.0, noBurnFire: 38, noBurnRange: 35 },
  { id: 'cook_anchovies', rawItemId: 'raw_anchovies', cookedItemId: 'anchovies', burntItemId: 'burnt_anchovies', reqLevel: 1, xp: 30.0, noBurnFire: 34, noBurnRange: 33 },
  { id: 'cook_herring', rawItemId: 'raw_herring', cookedItemId: 'herring', burntItemId: 'burnt_anchovies', reqLevel: 5, xp: 50.0, noBurnFire: 41, noBurnRange: 39 },
  { id: 'cook_trout', rawItemId: 'raw_trout', cookedItemId: 'trout', burntItemId: 'burnt_anchovies', reqLevel: 15, xp: 70.0, noBurnFire: 50, noBurnRange: 49 },
  { id: 'cook_salmon', rawItemId: 'raw_salmon', cookedItemId: 'salmon', burntItemId: 'burnt_anchovies', reqLevel: 25, xp: 90.0, noBurnFire: 58, noBurnRange: 55 },
  { id: 'cook_tuna', rawItemId: 'raw_tuna', cookedItemId: 'tuna', burntItemId: 'burnt_anchovies', reqLevel: 30, xp: 100.0, noBurnFire: 64, noBurnRange: 63 },
  { id: 'cook_lobster', rawItemId: 'raw_lobster', cookedItemId: 'lobster', burntItemId: 'burnt_lobster', reqLevel: 40, xp: 120.0, noBurnFire: 74, noBurnRange: 68 },
  { id: 'cook_swordfish', rawItemId: 'raw_swordfish', cookedItemId: 'swordfish', burntItemId: 'burnt_anchovies', reqLevel: 45, xp: 140.0, noBurnFire: 90, noBurnRange: 86 },
  ...F2P_EXTRA_COOKING_RECIPES,
  ...BONUS_COOKING_RECIPES,
];

export const COOKING_BY_RAW: Record<string, CookingRecipe> = Object.fromEntries(
  COOKING_RECIPES.map((r) => [r.rawItemId, r])
);

export interface SmeltingRecipe {
  id: string;
  barItemId: string;
  reqLevel: number;
  xp: number;
  successRate: number; // 0.5 for Iron at furnace, 1.0 for others
  inputs: readonly { itemId: string; qty: number }[];
}

export const SMELTING_RECIPES: readonly SmeltingRecipe[] = [
  { id: 'smelt_bronze', barItemId: 'bronze_bar', reqLevel: 1, xp: 6.25, successRate: 1.0, inputs: [{ itemId: 'copper_ore', qty: 1 }, { itemId: 'tin_ore', qty: 1 }] },
  ...F2P_EXTRA_SMELTING_RECIPES,
  { id: 'smelt_iron', barItemId: 'iron_bar', reqLevel: 15, xp: 12.5, successRate: 0.5, inputs: [{ itemId: 'iron_ore', qty: 1 }] },
  { id: 'smelt_silver', barItemId: 'silver_bar', reqLevel: 20, xp: 13.7, successRate: 1.0, inputs: [{ itemId: 'silver_ore', qty: 1 }] },
  { id: 'smelt_steel', barItemId: 'steel_bar', reqLevel: 25, xp: 17.5, successRate: 1.0, inputs: [{ itemId: 'iron_ore', qty: 1 }, { itemId: 'coal', qty: 2 }] },
  { id: 'smelt_gold', barItemId: 'gold_bar', reqLevel: 35, xp: 22.5, successRate: 1.0, inputs: [{ itemId: 'gold_ore', qty: 1 }] },
  { id: 'smelt_mithril', barItemId: 'mithril_bar', reqLevel: 40, xp: 30.0, successRate: 1.0, inputs: [{ itemId: 'mithril_ore', qty: 1 }, { itemId: 'coal', qty: 4 }] },
  { id: 'smelt_adamant', barItemId: 'adamantite_bar', reqLevel: 45, xp: 37.5, successRate: 1.0, inputs: [{ itemId: 'adamantite_ore', qty: 1 }, { itemId: 'coal', qty: 6 }] },
  { id: 'smelt_runite', barItemId: 'runite_bar', reqLevel: 50, xp: 50.0, successRate: 1.0, inputs: [{ itemId: 'runite_ore', qty: 1 }, { itemId: 'coal', qty: 8 }] },
];

export interface SmithingRecipe {
  id: string;
  barItemId: string;
  tier: MetalTier;
  outputItemId: string;
  outputQty: number;
  barsRequired: number;
  reqLevel: number;
  xp: number;
}

const SMITHING_SHAPES: readonly { suffix: string; bars: number; offset: number; qty?: number }[] = [
  { suffix: 'dagger', bars: 1, offset: 0 },
  { suffix: 'axe', bars: 1, offset: 1 },
  { suffix: 'mace', bars: 1, offset: 2 },
  { suffix: 'med_helm', bars: 1, offset: 3 },
  { suffix: 'sword', bars: 1, offset: 4 },
  { suffix: 'arrowtips', bars: 1, offset: 5, qty: 15 },
  { suffix: 'scimitar', bars: 2, offset: 5 },
  { suffix: 'longsword', bars: 2, offset: 6 },
  { suffix: 'full_helm', bars: 2, offset: 7 },
  { suffix: 'sq_shield', bars: 2, offset: 8 },
  { suffix: 'battleaxe', bars: 3, offset: 10 },
  { suffix: 'chainbody', bars: 3, offset: 11 },
  { suffix: 'kiteshield', bars: 3, offset: 12 },
  { suffix: '2h_sword', bars: 3, offset: 14 },
  { suffix: 'platelegs', bars: 3, offset: 16 },
  { suffix: 'platebody', bars: 5, offset: 18 },
];

const SMITHING_TIERS: readonly { tier: MetalTier; prefix: string; barItemId: string; baseLevel: number; xpPerBar: number }[] = [
  { tier: 'bronze', prefix: 'bronze', barItemId: 'bronze_bar', baseLevel: 1, xpPerBar: 12.5 },
  { tier: 'iron', prefix: 'iron', barItemId: 'iron_bar', baseLevel: 15, xpPerBar: 25.0 },
  { tier: 'steel', prefix: 'steel', barItemId: 'steel_bar', baseLevel: 25, xpPerBar: 37.5 },
  { tier: 'mithril', prefix: 'mithril', barItemId: 'mithril_bar', baseLevel: 35, xpPerBar: 50.0 },
  { tier: 'adamant', prefix: 'adamant', barItemId: 'adamantite_bar', baseLevel: 42, xpPerBar: 62.5 },
  { tier: 'rune', prefix: 'rune', barItemId: 'runite_bar', baseLevel: 50, xpPerBar: 75.0 },
];

const BASE_SMITHING_RECIPES: SmithingRecipe[] = SMITHING_TIERS.flatMap((t) =>
  SMITHING_SHAPES.map((s) => {
    const id = `smith_${t.prefix}_${s.suffix}`;
    const corrected = REBALANCED_SMITHING_LEVELS[id] ?? F2P_CORRECTED_BRONZE_SMITHING_LEVELS[id];
    return {
      id,
      barItemId: t.barItemId,
      tier: t.tier,
      outputItemId: `${t.prefix}_${s.suffix}`,
      outputQty: s.qty ?? 1,
      barsRequired: s.bars,
      reqLevel: corrected ?? Math.min(99, t.baseLevel + s.offset),
      xp: s.bars * t.xpPerBar,
    };
  })
);

export const SMITHING_RECIPES: readonly SmithingRecipe[] = [
  ...BASE_SMITHING_RECIPES,
  ...F2P_EXTRA_SMITHING_RECIPES.map((r) => {
    const corrected = REBALANCED_SMITHING_LEVELS[r.id] ?? F2P_CORRECTED_BRONZE_SMITHING_LEVELS[r.id];
    return corrected !== undefined ? { ...r, reqLevel: corrected } : r;
  }),
];

export const SMITHING_BY_BAR: Record<string, SmithingRecipe[]> = {};
for (const r of SMITHING_RECIPES) {
  (SMITHING_BY_BAR[r.barItemId] ??= []).push(r);
}
for (const list of Object.values(SMITHING_BY_BAR)) {
  list.sort((a, b) => a.reqLevel - b.reqLevel);
}

export interface CraftingRecipe {
  id: string;
  kind: 'spin' | 'tan' | 'leather' | 'gem' | 'fletch';
  inputItemId: string;
  secondaryItemId?: string;
  outputItemId: string;
  outputQty: number;
  reqLevel: number;
  skill: 'crafting' | 'fletching';
  xp: number;
  coinCost?: number;
}

export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  // Spinning Wheel
  { id: 'spin_wool', kind: 'spin', inputItemId: 'wool', outputItemId: 'ball_of_wool', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 2.5 },
  // Al Kharid Tanner (Ellis)
  { id: 'tan_soft_leather', kind: 'tan', inputItemId: 'cowhide', outputItemId: 'leather', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 0, coinCost: 1 },
  { id: 'tan_hard_leather', kind: 'tan', inputItemId: 'cowhide', outputItemId: 'hard_leather', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 0, coinCost: 3 },
  // Needle + Leather
  { id: 'craft_leather_gloves', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_gloves', outputQty: 1, reqLevel: 1, skill: 'crafting', xp: 13.75 },
  { id: 'craft_leather_boots', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_boots', outputQty: 1, reqLevel: 7, skill: 'crafting', xp: 16.25 },
  { id: 'craft_leather_cowl', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_cowl', outputQty: 1, reqLevel: 9, skill: 'crafting', xp: 18.5 },
  { id: 'craft_leather_vambraces', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_vambraces', outputQty: 1, reqLevel: 11, skill: 'crafting', xp: 22.0 },
  { id: 'craft_leather_body', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_body', outputQty: 1, reqLevel: 14, skill: 'crafting', xp: 25.0 },
  { id: 'craft_leather_chaps', kind: 'leather', inputItemId: 'leather', outputItemId: 'leather_chaps', outputQty: 1, reqLevel: 18, skill: 'crafting', xp: 27.0 },
  { id: 'craft_hardleather_body', kind: 'leather', inputItemId: 'hard_leather', outputItemId: 'hardleather_body', outputQty: 1, reqLevel: 28, skill: 'crafting', xp: 35.0 },
  ...F2P_EXTRA_CRAFTING_RECIPES,
  ...BONUS_CRAFTING_RECIPES,
  // Chisel + Uncut Gems
  { id: 'cut_sapphire', kind: 'gem', inputItemId: 'uncut_sapphire', outputItemId: 'sapphire', outputQty: 1, reqLevel: 20, skill: 'crafting', xp: 50.0 },
  { id: 'cut_emerald', kind: 'gem', inputItemId: 'uncut_emerald', outputItemId: 'emerald', outputQty: 1, reqLevel: 27, skill: 'crafting', xp: 67.5 },
  { id: 'cut_ruby', kind: 'gem', inputItemId: 'uncut_ruby', outputItemId: 'ruby', outputQty: 1, reqLevel: 34, skill: 'crafting', xp: 85.0 },
  { id: 'cut_diamond', kind: 'gem', inputItemId: 'uncut_diamond', outputItemId: 'diamond', outputQty: 1, reqLevel: 43, skill: 'crafting', xp: 107.5 },
  // Fletching (Knife + Logs, Feathers + Shafts, Arrowtips + Headless) + Wave 6 Fletching & Bow String Spinning
  { id: 'fletch_shafts', kind: 'fletch', inputItemId: 'logs', outputItemId: 'arrow_shaft', outputQty: 15, reqLevel: 1, skill: 'fletching', xp: 5.0 },
  { id: 'fletch_shortbow', kind: 'fletch', inputItemId: 'logs', outputItemId: 'shortbow', outputQty: 1, reqLevel: 5, skill: 'fletching', xp: 10.0 },
  { id: 'fletch_oak_shortbow', kind: 'fletch', inputItemId: 'oak_logs', outputItemId: 'oak_shortbow', outputQty: 1, reqLevel: 20, skill: 'fletching', xp: 16.5 },
  { id: 'fletch_willow_shortbow', kind: 'fletch', inputItemId: 'willow_logs', outputItemId: 'willow_shortbow', outputQty: 1, reqLevel: 35, skill: 'fletching', xp: 33.3 },
  ...WAVE6_FLETCHING_RECIPES,
];

// ============================================================================
// 10. AUTHENTIC NPC SHOP TABLES
// ============================================================================

export interface ShopDef {
  id: string;
  name: string;
  isGeneralStore: boolean;
  reqQuestPoints?: number;
  stock: readonly { itemId: string; qty: number; priceOverride?: number }[];
}

export const SHOPS: Record<string, ShopDef> = {
  lumbridge_general: {
    id: 'lumbridge_general',
    name: 'Lumbridge General Store',
    isGeneralStore: true,
    stock: [
      { itemId: 'pot', qty: 10 },
      { itemId: 'bucket', qty: 10 },
      { itemId: 'tinderbox', qty: 10 },
      { itemId: 'chisel', qty: 5 },
      { itemId: 'hammer', qty: 5 },
      { itemId: 'shears', qty: 5 },
      { itemId: 'knife', qty: 5 },
      { itemId: 'needle', qty: 10 },
      { itemId: 'thread', qty: 100 },
      { itemId: 'small_fishing_net', qty: 5 },
      { itemId: 'fishing_rod', qty: 5 },
      { itemId: 'fly_fishing_rod', qty: 5 },
      { itemId: 'fishing_bait', qty: 200 },
      { itemId: 'feather', qty: 200 },
      { itemId: 'lobster_pot', qty: 3 },
      { itemId: 'harpoon', qty: 3 },
    ],
  },
  bobs_axes: {
    id: 'bobs_axes',
    name: "Bob's Brilliant Axes",
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_pickaxe', qty: 10 },
      { itemId: 'iron_pickaxe', qty: 5 },
      { itemId: 'steel_pickaxe', qty: 3 },
      { itemId: 'mithril_pickaxe', qty: 2 },
      { itemId: 'bronze_axe', qty: 10 },
      { itemId: 'iron_axe', qty: 5 },
      { itemId: 'steel_axe', qty: 3 },
      { itemId: 'mithril_axe', qty: 2 },
      { itemId: 'bronze_battleaxe', qty: 5 },
      { itemId: 'iron_battleaxe', qty: 3 },
      { itemId: 'steel_battleaxe', qty: 2 },
    ],
  },
  zekes_scimitars: {
    id: 'zekes_scimitars',
    name: "Zeke's Superior Scimitars",
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_scimitar', qty: 10 },
      { itemId: 'iron_scimitar', qty: 5 },
      { itemId: 'steel_scimitar', qty: 3 },
      { itemId: 'mithril_scimitar', qty: 2 },
      { itemId: 'adamant_scimitar', qty: 1 },
    ],
  },
  zaff_staves: {
    id: 'zaff_staves',
    name: "Zaff's Superior Staves",
    isGeneralStore: false,
    stock: [
      { itemId: 'wooden_staff', qty: 10 },
      { itemId: 'staff_of_air', qty: 5 },
      { itemId: 'staff_of_water', qty: 5 },
      { itemId: 'staff_of_earth', qty: 5 },
      { itemId: 'staff_of_fire', qty: 5 },
      { itemId: 'wizard_hat', qty: 5 },
      { itemId: 'wizard_robe_top', qty: 5 },
      { itemId: 'wizard_robe_bottom', qty: 5 },
      { itemId: 'amulet_of_magic', qty: 2 },
    ],
  },
  lowe_archery: {
    id: 'lowe_archery',
    name: "Lowe's Archery Emporium",
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_arrow', qty: 1000 },
      { itemId: 'iron_arrow', qty: 500 },
      { itemId: 'steel_arrow', qty: 250 },
      { itemId: 'mithril_arrow', qty: 100 },
      { itemId: 'adamant_arrow', qty: 50 },
      { itemId: 'shortbow', qty: 5 },
      { itemId: 'oak_shortbow', qty: 3 },
      { itemId: 'willow_shortbow', qty: 2 },
      { itemId: 'maple_shortbow', qty: 1 },
      { itemId: 'longbow', qty: 3 },
      { itemId: 'leather_cowl', qty: 5 },
      { itemId: 'leather_body', qty: 5 },
      { itemId: 'leather_chaps', qty: 5 },
      { itemId: 'leather_vambraces', qty: 5 },
      { itemId: 'green_dhide_vambs', qty: 2 },
      { itemId: 'green_dhide_chaps', qty: 2 },
    ],
  },
  varrock_swords: {
    id: 'varrock_swords',
    name: 'Varrock Swordshop',
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_sword', qty: 5 },
      { itemId: 'iron_sword', qty: 5 },
      { itemId: 'steel_sword', qty: 4 },
      { itemId: 'mithril_sword', qty: 2 },
      { itemId: 'adamant_sword', qty: 1 },
      { itemId: 'rune_sword', qty: 1 },
      { itemId: 'bronze_longsword', qty: 4 },
      { itemId: 'iron_longsword', qty: 4 },
      { itemId: 'steel_longsword', qty: 3 },
      { itemId: 'mithril_longsword', qty: 2 },
      { itemId: 'adamant_longsword', qty: 1 },
      { itemId: 'bronze_dagger', qty: 10 },
      { itemId: 'iron_dagger', qty: 5 },
      { itemId: 'steel_dagger', qty: 4 },
    ],
  },
  horvik_armour: {
    id: 'horvik_armour',
    name: "Horvik's Armour Shop",
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_chainbody', qty: 5 },
      { itemId: 'iron_chainbody', qty: 5 },
      { itemId: 'steel_chainbody', qty: 3 },
      { itemId: 'mithril_chainbody', qty: 2 },
      { itemId: 'rune_chainbody', qty: 1 },
      { itemId: 'bronze_platebody', qty: 3 },
      { itemId: 'iron_platebody', qty: 3 },
      { itemId: 'steel_platebody', qty: 2 },
      { itemId: 'bronze_platelegs', qty: 3 },
      { itemId: 'iron_platelegs', qty: 3 },
      { itemId: 'steel_platelegs', qty: 2 },
      { itemId: 'bronze_full_helm', qty: 5 },
      { itemId: 'iron_full_helm', qty: 4 },
      { itemId: 'steel_full_helm', qty: 3 },
      { itemId: 'iron_kiteshield', qty: 4 },
      { itemId: 'steel_kiteshield', qty: 3 },
    ],
  },
  aubury_runes: {
    id: 'aubury_runes',
    name: "Aubury's Rune Shop",
    isGeneralStore: false,
    stock: [
      { itemId: 'air_rune', qty: 5000 },
      { itemId: 'water_rune', qty: 5000 },
      { itemId: 'earth_rune', qty: 5000 },
      { itemId: 'fire_rune', qty: 5000 },
      { itemId: 'mind_rune', qty: 5000 },
      { itemId: 'body_rune', qty: 2000 },
      { itemId: 'chaos_rune', qty: 500 },
      { itemId: 'nature_rune', qty: 250 },
      { itemId: 'law_rune', qty: 250 },
      { itemId: 'death_rune', qty: 100 },
    ],
  },
  blue_moon_inn: {
    id: 'blue_moon_inn',
    name: 'Blue Moon Inn',
    isGeneralStore: false,
    stock: [
      { itemId: 'beer', qty: 50, priceOverride: 2 },
      { itemId: 'bread', qty: 20 },
      { itemId: 'cooked_meat', qty: 20 },
      { itemId: 'jug_of_wine', qty: 15 },
    ],
  },
  champions_guild: {
    id: 'champions_guild',
    name: "Champions' Guild Shop",
    isGeneralStore: false,
    reqQuestPoints: 6,
    stock: [
      { itemId: 'rune_platebody', qty: 2 },
      { itemId: 'rune_platelegs', qty: 2 },
      { itemId: 'rune_full_helm', qty: 2 },
      { itemId: 'rune_kiteshield', qty: 2 },
      { itemId: 'rune_scimitar', qty: 2 },
      { itemId: 'rune_2h_sword', qty: 2 },
      { itemId: 'rune_axe', qty: 2 },
      { itemId: 'rune_pickaxe', qty: 2 },
      { itemId: 'green_dhide_body', qty: 2 },
      { itemId: 'magic_shortbow', qty: 2 },
      { itemId: 'amulet_of_power', qty: 2 },
      { itemId: 'amulet_of_strength', qty: 2 },
      { itemId: 'dragon_dagger', qty: 1 },
      { itemId: 'dragon_scimitar', qty: 1 },
      { itemId: 'prayer_potion_4', qty: 10 },
      { itemId: 'super_attack_4', qty: 10 },
      { itemId: 'super_strength_4', qty: 10 },
      { itemId: 'lobster', qty: 50 },
      { itemId: 'swordfish', qty: 30 },
    ],
  },
  aggie_dyes: {
    id: 'aggie_dyes',
    name: "Aggie's Dye Shop",
    isGeneralStore: false,
    stock: [
      { itemId: 'red_dye', qty: 20, priceOverride: 5 },
      { itemId: 'yellow_dye', qty: 20, priceOverride: 5 },
      { itemId: 'orange_dye', qty: 20, priceOverride: 5 },
      { itemId: 'blue_dye', qty: 20, priceOverride: 5 },
      { itemId: 'attack_potion_4', qty: 10 },
      { itemId: 'strength_potion_4', qty: 10 },
      { itemId: 'defence_potion_4', qty: 10 },
      { itemId: 'energy_potion_4', qty: 10 },
    ],
  },
  al_kharid_gems: {
    id: 'al_kharid_gems',
    name: 'Al Kharid Gem Trader',
    isGeneralStore: false,
    stock: [
      { itemId: 'chisel', qty: 10 },
      { itemId: 'uncut_sapphire', qty: 3 },
      { itemId: 'uncut_emerald', qty: 2 },
      { itemId: 'sapphire', qty: 2 },
      { itemId: 'emerald', qty: 1 },
      { itemId: 'amulet_of_accuracy', qty: 3 },
      { itemId: 'amulet_of_strength', qty: 2 },
      { itemId: 'red_cape', qty: 5 },
      { itemId: 'blue_cape', qty: 5 },
      { itemId: 'black_cape', qty: 5 },
    ],
  },
  al_kharid_silk: {
    id: 'al_kharid_silk',
    name: 'Al Kharid Silk Trader',
    isGeneralStore: true,
    stock: [
      { itemId: 'silk', qty: 10 },
      { itemId: 'monks_robe_top', qty: 3 },
      { itemId: 'monks_robe_bottom', qty: 3 },
    ],
  },
  falador_armour: {
    id: 'falador_armour',
    name: "Cassie's Shield & Armour Shop",
    isGeneralStore: false,
    stock: [
      { itemId: 'wooden_shield', qty: 10 },
      { itemId: 'bronze_kiteshield', qty: 5 },
      { itemId: 'iron_kiteshield', qty: 4 },
      { itemId: 'steel_kiteshield', qty: 3 },
      { itemId: 'mithril_kiteshield', qty: 2 },
      { itemId: 'iron_chainbody', qty: 4 },
      { itemId: 'steel_chainbody', qty: 3 },
      { itemId: 'mithril_chainbody', qty: 2 },
      { itemId: 'steel_med_helm', qty: 4 },
      { itemId: 'mithril_full_helm', qty: 2 },
    ],
  },
  port_sarim_fishing: {
    id: 'port_sarim_fishing',
    name: "Gerrant's Fishy Business",
    isGeneralStore: false,
    stock: [
      { itemId: 'small_fishing_net', qty: 10 },
      { itemId: 'fishing_rod', qty: 10 },
      { itemId: 'fly_fishing_rod', qty: 10 },
      { itemId: 'harpoon', qty: 10 },
      { itemId: 'lobster_pot', qty: 10 },
      { itemId: 'fishing_bait', qty: 1000 },
      { itemId: 'feather', qty: 1000 },
      { itemId: 'raw_shrimps', qty: 50 },
      { itemId: 'raw_sardine', qty: 50 },
      { itemId: 'raw_lobster', qty: 20 },
    ],
  },
  rimmington_general: {
    id: 'rimmington_general',
    name: 'Rimmington General Store',
    isGeneralStore: true,
    stock: [
      { itemId: 'pot', qty: 10 },
      { itemId: 'bucket', qty: 10 },
      { itemId: 'tinderbox', qty: 10 },
      { itemId: 'hammer', qty: 10 },
      { itemId: 'chisel', qty: 10 },
      { itemId: 'spade', qty: 10 },
      { itemId: 'bronze_pickaxe', qty: 5 },
      { itemId: 'bronze_axe', qty: 5 },
      { itemId: 'beer', qty: 20 },
    ],
  },
  oziach_armour: {
    id: 'oziach_armour',
    name: "Oziach's Rune Platebody Shop",
    isGeneralStore: false,
    reqQuestPoints: 12,
    stock: [
      { itemId: 'rune_platebody', qty: 2 },
      { itemId: 'green_dhide_body', qty: 2 },
      { itemId: 'anti_dragon_shield', qty: 5 },
      { itemId: 'antifire_potion_4', qty: 10 },
      { itemId: 'amulet_of_glory', qty: 1 },
    ],
  },
  thessalia_clothes: {
    id: 'thessalia_clothes',
    name: "Thessalia's Fine Clothes",
    isGeneralStore: false,
    stock: [
      { itemId: 'red_cape', qty: 10 },
      { itemId: 'blue_cape', qty: 10 },
      { itemId: 'black_cape', qty: 10 },
      { itemId: 'team_cape_blue', qty: 10 },
      { itemId: 'team_cape_red', qty: 10 },
      { itemId: 'team_cape_green', qty: 10 },
      { itemId: 'chefs_hat', qty: 5 },
      { itemId: 'leather_boots', qty: 10 },
      { itemId: 'leather_gloves', qty: 10 },
    ],
  },
  apothecary_potions: {
    id: 'apothecary_potions',
    name: "Varrock Apothecary",
    isGeneralStore: false,
    stock: [
      { itemId: 'attack_potion_4', qty: 10 },
      { itemId: 'strength_potion_4', qty: 10 },
      { itemId: 'defence_potion_4', qty: 10 },
      { itemId: 'energy_potion_4', qty: 10 },
      { itemId: 'super_energy_4', qty: 5 },
      { itemId: 'prayer_potion_4', qty: 5 },
      { itemId: 'antifire_potion_4', qty: 5 },
    ],
  },
  betty_magic: {
    id: 'betty_magic',
    name: "Betty's Magic Emporium",
    isGeneralStore: false,
    stock: [
      { itemId: 'air_rune', qty: 2000 },
      { itemId: 'water_rune', qty: 2000 },
      { itemId: 'earth_rune', qty: 2000 },
      { itemId: 'fire_rune', qty: 2000 },
      { itemId: 'mind_rune', qty: 2000 },
      { itemId: 'body_rune', qty: 1000 },
      { itemId: 'chaos_rune', qty: 250 },
      { itemId: 'wizard_hat', qty: 5 },
      { itemId: 'black_wizard_hat', qty: 5 },
      { itemId: 'mystic_hat', qty: 1 },
      { itemId: 'air_battlestaff', qty: 1 },
    ],
  },
  brian_battleaxes: {
    id: 'brian_battleaxes',
    name: "Brian's Battleaxe Bazaar",
    isGeneralStore: false,
    stock: [
      { itemId: 'bronze_battleaxe', qty: 5 },
      { itemId: 'iron_battleaxe', qty: 4 },
      { itemId: 'steel_battleaxe', qty: 3 },
      { itemId: 'mithril_battleaxe', qty: 2 },
      { itemId: 'adamant_battleaxe', qty: 1 },
      { itemId: 'plank', qty: 20 },
      { itemId: 'steel_nails', qty: 500 },
    ],
  },
  shantay_pass_shop: {
    id: 'shantay_pass_shop',
    name: 'Shantay Pass Desert Outfitter',
    isGeneralStore: true,
    stock: [
      { itemId: 'spade', qty: 10 },
      { itemId: 'bucket', qty: 10 },
      { itemId: 'meat_pie', qty: 20 },
      { itemId: 'apple_pie', qty: 20 },
      { itemId: 'stew', qty: 15 },
      { itemId: 'curry', qty: 10 },
      { itemId: 'super_energy_4', qty: 10 },
    ],
  },
};

// Patch all 22 existing shops to 100% authentic F2P stock, register 35 additional F2P shops + 3 Wave 4 bonus shops + 2 Wave 6 endgame shops (62 total!)
registerF2pShopExpansion(SHOPS);
registerBonusShopExpansion(SHOPS);
registerWave6ShopExpansion(SHOPS);

export interface RunecraftAltarDef {
  id: 'air' | 'mind' | 'water' | 'earth' | 'fire' | 'body';
  name: string;
  runeId: string;
  talismanId: string;
  tiaraId?: string;
  reqLevel: number;
  xpPerEssence: number;
  tiaraXp?: number;
  multiplierStep?: number;
}

export const RUNECRAFT_ALTARS: Record<string, RunecraftAltarDef> = {
  ...F2P_ALL_6_RUNECRAFT_ALTARS,
};

export const BEGINNER_CLUE_REWARDS: readonly { itemId: string; minQty: number; maxQty: number; weight: number }[] =
  F2P_AUTHENTIC_BEGINNER_CLUE_REWARDS;
