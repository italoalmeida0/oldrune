// Authentic 100% OSRS F2P Item, Recipe, Gathering, Altar & Beginner Clue Expansion
// Strictly additive module (numericId >= 501) designed to merge cleanly with shared/items.ts.
// Covers: Mind Talisman + 6 RC Tiaras, Black weapons/armour, Bronze->Rune Warhammers/Plateskirts/Nails,
// Studded Leather & Coif, Stronghold Boots & Skull Sceptre, Brass/Dusty/Maze/Melzar Keys, Barronite & Blurite,
// Full F2P Pies/Cakes/Pizzas/Kebabs/Ales/Wine/Water Containers, Pottery, Gold/Silver/Gem Jewellery & Moulds,
// Aggie's Dyes, Chronicle & Explorer's Ring, Beginner Clue Uniques, and ALL 10 Missing F2P Quest Items.

import { METAL_TIER_COLORS, type EquipmentSlot, type MetalTier, type WeaponStyle } from './types.js';
import type { SkillId } from './skills.js';
import type {
  CookingRecipe,
  CraftingRecipe,
  FishingMethodDef,
  ItemBonuses,
  ItemDef,
  MiningRockDef,
  RunecraftAltarDef,
  SmeltingRecipe,
  SmithingRecipe,
  WoodcuttingTreeDef,
} from './items.js';

type RawExpansionItem = Omit<
  ItemDef,
  'numericId' | 'highAlch' | 'lowAlch' | 'metalTier' | 'tradeable' | 'noteable'
> & {
  metalTier?: MetalTier;
  tradeable?: boolean;
  noteable?: boolean;
};

const RAW_EXPANSION_ITEMS: RawExpansionItem[] = [];

function addExpItem(spec: RawExpansionItem): void {
  RAW_EXPANSION_ITEMS.push(spec);
}

// ============================================================================
// 1. RUNECRAFTING: MIND TALISMAN, SILVER TIARA & ALL 6 F2P TIARAS
// ============================================================================
addExpItem({ id: 'mind_talisman', name: 'Mind talisman', examine: 'A mysterious power emanates from the talisman.', stackable: false, weightKg: 0.1, value: 4, colorHex: '#D87C2E' });
addExpItem({ id: 'tiara_mould', name: 'Tiara mould', examine: 'Used to make silver tiaras in a furnace.', stackable: false, weightKg: 0.1, value: 100, colorHex: '#8C7B6B' });
addExpItem({ id: 'silver_tiara', name: 'Tiara', examine: 'A plain silver tiara. Infuse it at a Runecrafting altar.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#D4DCE2' });
addExpItem({ id: 'air_tiara', name: 'Air tiara', examine: 'A tiara infused with the power of Air.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#EEF4FA' });
addExpItem({ id: 'mind_tiara', name: 'Mind tiara', examine: 'A tiara infused with the power of Mind.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#E88B38' });
addExpItem({ id: 'water_tiara', name: 'Water tiara', examine: 'A tiara infused with the power of Water.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#3B82D6' });
addExpItem({ id: 'earth_tiara', name: 'Earth tiara', examine: 'A tiara infused with the power of Earth.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#8B6538' });
addExpItem({ id: 'fire_tiara', name: 'Fire tiara', examine: 'A tiara infused with the power of Fire.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#D94025' });
addExpItem({ id: 'body_tiara', name: 'Body tiara', examine: 'A tiara infused with the power of Body.', stackable: false, weightKg: 0.4, value: 100, equipSlot: 'head', metalTier: 'silver', equipMeshId: 'tiara_rc', colorHex: '#4E5BA6' });

// ============================================================================
// 2. COMPLETE BLACK WEAPONS & ARMOUR (LVL 10 ATK / DEF — NON-SMITHABLE F2P!)
// ============================================================================
// (black_axe & black_pickaxe already exist in shared/items.ts)
addExpItem({ id: 'black_dagger', name: 'Black dagger', examine: 'Short but pointy and dark as night.', stackable: false, weightKg: 0.4, value: 240, equipSlot: 'weapon', weaponStyle: 'dagger', attackSpeed: 4, metalTier: 'black', equipMeshId: 'wpn_dagger', reqLevels: { attack: 10 }, bonuses: { stabAtk: 10, slashAtk: 5, crushAtk: -4, magicAtk: 1, stabDef: 0, slashDef: 1, crushDef: 1, magicDef: 1, meleeStr: 7 } });
addExpItem({ id: 'black_mace', name: 'Black mace', examine: 'A spiky dark mace.', stackable: false, weightKg: 1.8, value: 432, equipSlot: 'weapon', weaponStyle: 'mace', attackSpeed: 4, metalTier: 'black', equipMeshId: 'wpn_mace', reqLevels: { attack: 10 }, bonuses: { stabAtk: 7, slashAtk: -2, crushAtk: 13, meleeStr: 13, prayer: 2 } });
addExpItem({ id: 'black_sword', name: 'Black sword', examine: 'A razor sharp dark blade.', stackable: false, weightKg: 1.8, value: 624, equipSlot: 'weapon', weaponStyle: 'sword', attackSpeed: 4, metalTier: 'black', equipMeshId: 'wpn_sword', reqLevels: { attack: 10 }, bonuses: { stabAtk: 14, slashAtk: 10, crushAtk: -2, stabDef: 0, slashDef: 2, crushDef: 1, meleeStr: 12 } });
addExpItem({ id: 'black_scimitar', name: 'Black scimitar', examine: 'A vicious curved black sword.', stackable: false, weightKg: 1.8, value: 768, equipSlot: 'weapon', weaponStyle: 'scimitar', attackSpeed: 4, metalTier: 'black', equipMeshId: 'wpn_scimitar', reqLevels: { attack: 10 }, bonuses: { stabAtk: 4, slashAtk: 19, crushAtk: -2, slashDef: 1, meleeStr: 14 } });
addExpItem({ id: 'black_longsword', name: 'Black longsword', examine: 'A razor sharp dark longsword.', stackable: false, weightKg: 1.8, value: 960, equipSlot: 'weapon', weaponStyle: 'longsword', attackSpeed: 5, metalTier: 'black', equipMeshId: 'wpn_longsword', reqLevels: { attack: 10 }, bonuses: { stabAtk: 11, slashAtk: 16, crushAtk: -2, slashDef: 3, crushDef: 2, meleeStr: 16 } });
addExpItem({ id: 'black_battleaxe', name: 'Black battleaxe', examine: 'A vicious dark battleaxe.', stackable: false, weightKg: 2.2, value: 1248, equipSlot: 'weapon', weaponStyle: 'battleaxe', attackSpeed: 6, metalTier: 'black', equipMeshId: 'wpn_battleaxe', reqLevels: { attack: 10 }, bonuses: { stabAtk: -2, slashAtk: 16, crushAtk: 13, slashDef: 1, meleeStr: 24 } });
addExpItem({ id: 'black_2h_sword', name: 'Black 2h sword', examine: 'A heavy two-handed black sword.', stackable: false, weightKg: 3.6, value: 1920, equipSlot: 'weapon', twoHanded: true, weaponStyle: 'two_handed', attackSpeed: 7, metalTier: 'black', equipMeshId: 'wpn_2h_sword', reqLevels: { attack: 10 }, bonuses: { stabAtk: -4, slashAtk: 26, crushAtk: 19, meleeStr: 26 } });
addExpItem({ id: 'black_med_helm', name: 'Black med helm', examine: 'A medium sized dark helmet.', stackable: false, weightKg: 1.8, value: 576, equipSlot: 'head', metalTier: 'black', equipMeshId: 'helm_med', reqLevels: { defence: 10 }, bonuses: { magicAtk: -1, rangedAtk: -1, stabDef: 10, slashDef: 11, crushDef: 9, magicDef: -1, rangedDef: 10 } });
addExpItem({ id: 'black_full_helm', name: 'Black full helm', examine: 'A full face dark helmet.', stackable: false, weightKg: 2.7, value: 1056, equipSlot: 'head', metalTier: 'black', equipMeshId: 'helm_full', reqLevels: { defence: 10 }, bonuses: { magicAtk: -6, rangedAtk: -2, stabDef: 13, slashDef: 14, crushDef: 11, magicDef: -1, rangedDef: 13 } });
addExpItem({ id: 'black_sq_shield', name: 'Black sq shield', examine: 'A medium dark square shield.', stackable: false, weightKg: 3.6, value: 1152, equipSlot: 'shield', metalTier: 'black', equipMeshId: 'shield_sq', reqLevels: { defence: 10 }, bonuses: { magicAtk: -4, rangedAtk: -1, stabDef: 15, slashDef: 17, crushDef: 16, magicDef: -1, rangedDef: 15 } });
addExpItem({ id: 'black_kiteshield', name: 'Black kiteshield', examine: 'A large dark metal shield.', stackable: false, weightKg: 5.4, value: 1632, equipSlot: 'shield', metalTier: 'black', equipMeshId: 'shield_kite', reqLevels: { defence: 10 }, bonuses: { magicAtk: -8, rangedAtk: -2, stabDef: 19, slashDef: 21, crushDef: 20, magicDef: -1, rangedDef: 19 } });
addExpItem({ id: 'black_chainbody', name: 'Black chainbody', examine: 'A series of connected dark metal rings.', stackable: false, weightKg: 6.8, value: 1440, equipSlot: 'body', metalTier: 'black', equipMeshId: 'armor_chainbody', reqLevels: { defence: 10 }, bonuses: { magicAtk: -15, stabDef: 17, slashDef: 24, crushDef: 29, magicDef: -3, rangedDef: 19 } });
addExpItem({ id: 'black_platelegs', name: 'Black platelegs', examine: 'These look pretty heavy.', stackable: false, weightKg: 9.0, value: 1920, equipSlot: 'legs', metalTier: 'black', equipMeshId: 'armor_platelegs', reqLevels: { defence: 10 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 20, slashDef: 19, crushDef: 17, magicDef: -4, rangedDef: 19 } });
addExpItem({ id: 'black_plateskirt', name: 'Black plateskirt', examine: 'A dark plated skirt.', stackable: false, weightKg: 8.0, value: 1920, equipSlot: 'legs', metalTier: 'black', equipMeshId: 'legs_skirt', reqLevels: { defence: 10 }, bonuses: { magicAtk: -21, rangedAtk: -7, stabDef: 20, slashDef: 19, crushDef: 17, magicDef: -4, rangedDef: 19 } });
addExpItem({ id: 'black_platebody', name: 'Black platebody', examine: 'Provides excellent dark protection.', stackable: false, weightKg: 9.9, value: 3840, equipSlot: 'body', metalTier: 'black', equipMeshId: 'armor_platebody', reqLevels: { defence: 10 }, bonuses: { magicAtk: -30, rangedAtk: -10, stabDef: 41, slashDef: 40, crushDef: 35, magicDef: -6, rangedDef: 38 } });

// ============================================================================
// 3. WARHAMMERS (STRENGTH-REQ CRUSH WEAPONS, 6-TICK), PLATESKIRTS & NAILS
// ============================================================================
const WARHAMMER_SPECS: readonly {
  tier: MetalTier;
  label: string;
  strReq: number;
  crushAtk: number;
  meleeStr: number;
  value: number;
}[] = [
  { tier: 'bronze', label: 'Bronze', strReq: 1, crushAtk: 6, meleeStr: 8, value: 49 },
  { tier: 'iron', label: 'Iron', strReq: 1, crushAtk: 10, meleeStr: 11, value: 171 },
  { tier: 'steel', label: 'Steel', strReq: 5, crushAtk: 16, meleeStr: 16, value: 610 },
  { tier: 'black', label: 'Black', strReq: 10, crushAtk: 21, meleeStr: 21, value: 1171 },
  { tier: 'mithril', label: 'Mithril', strReq: 20, crushAtk: 24, meleeStr: 23, value: 1586 },
  { tier: 'adamant', label: 'Adamant', strReq: 30, crushAtk: 35, meleeStr: 34, value: 3904 },
  { tier: 'rune', label: 'Rune', strReq: 40, crushAtk: 53, meleeStr: 51, value: 41500 },
];

for (const wh of WARHAMMER_SPECS) {
  addExpItem({
    id: `${wh.tier}_warhammer`,
    name: `${wh.label} warhammer`,
    examine: `I don't think it's intended for joinery.`,
    stackable: false,
    weightKg: 1.8,
    value: wh.value,
    equipSlot: 'weapon',
    weaponStyle: 'mace', // Crush attack style (accurate/aggressive/defensive)
    attackSpeed: 6,
    metalTier: wh.tier,
    equipMeshId: 'wpn_warhammer',
    reqLevels: wh.strReq > 1 ? { strength: wh.strReq } : undefined,
    bonuses: {
      stabAtk: -4,
      slashAtk: -4,
      crushAtk: wh.crushAtk,
      magicAtk: -4,
      meleeStr: wh.meleeStr,
    },
  });
}

const PLATESKIRT_SPECS: readonly {
  tier: MetalTier;
  label: string;
  defReq: number;
  value: number;
  stabDef: number;
  slashDef: number;
  crushDef: number;
  rangedDef: number;
}[] = [
  { tier: 'bronze', label: 'Bronze', defReq: 1, value: 80, stabDef: 8, slashDef: 7, crushDef: 6, rangedDef: 7 },
  { tier: 'iron', label: 'Iron', defReq: 1, value: 280, stabDef: 11, slashDef: 10, crushDef: 9, rangedDef: 10 },
  { tier: 'steel', label: 'Steel', defReq: 5, value: 1000, stabDef: 17, slashDef: 16, crushDef: 15, rangedDef: 16 },
  { tier: 'mithril', label: 'Mithril', defReq: 20, value: 2600, stabDef: 24, slashDef: 23, crushDef: 21, rangedDef: 23 },
  { tier: 'adamant', label: 'Adamant', defReq: 30, value: 6400, stabDef: 33, slashDef: 31, crushDef: 29, rangedDef: 31 },
  { tier: 'rune', label: 'Rune', defReq: 40, value: 64000, stabDef: 51, slashDef: 49, crushDef: 47, rangedDef: 49 },
];

for (const ps of PLATESKIRT_SPECS) {
  addExpItem({
    id: `${ps.tier}_plateskirt`,
    name: `${ps.label} plateskirt`,
    examine: `A sturdy ${ps.label.toLowerCase()} plateskirt.`,
    stackable: false,
    weightKg: 8.0,
    value: ps.value,
    equipSlot: 'legs',
    metalTier: ps.tier,
    equipMeshId: 'legs_skirt',
    reqLevels: ps.defReq > 1 ? { defence: ps.defReq } : undefined,
    bonuses: {
      magicAtk: -21,
      rangedAtk: -7,
      stabDef: ps.stabDef,
      slashDef: ps.slashDef,
      crushDef: ps.crushDef,
      magicDef: -4,
      rangedDef: ps.rangedDef,
    },
  });
}

// Nails (steel_nails already exists in shared/items.ts)
addExpItem({ id: 'bronze_nails', name: 'Bronze nails', examine: 'Keeps things in place fairly permanently.', stackable: true, noteable: false, weightKg: 0, value: 2, metalTier: 'bronze' });
addExpItem({ id: 'iron_nails', name: 'Iron nails', examine: 'Keeps things in place fairly permanently.', stackable: true, noteable: false, weightKg: 0, value: 4, metalTier: 'iron' });
addExpItem({ id: 'mithril_nails', name: 'Mithril nails', examine: 'Keeps things in place fairly permanently.', stackable: true, noteable: false, weightKg: 0, value: 30, metalTier: 'mithril' });
addExpItem({ id: 'adamant_nails', name: 'Adamantite nails', examine: 'Keeps things in place fairly permanently.', stackable: true, noteable: false, weightKg: 0, value: 60, metalTier: 'adamant' });
addExpItem({ id: 'rune_nails', name: 'Rune nails', examine: 'Keeps things in place fairly permanently.', stackable: true, noteable: false, weightKg: 0, value: 120, metalTier: 'rune' });
addExpItem({ id: 'steel_studs', name: 'Steel studs', examine: 'Used to strengthen leather armour.', stackable: false, weightKg: 0.1, value: 200, metalTier: 'steel' });

// ============================================================================
// 4. RANGED, TUTOR, CAMDOZAAL, BLURITE, STRONGHOLD & UTILITY EQUIPMENT
// ============================================================================
addExpItem({ id: 'maple_longbow', name: 'Maple longbow', examine: 'A fine longbow crafted from maple wood.', stackable: false, weightKg: 1.8, value: 640, equipSlot: 'weapon', twoHanded: true, weaponStyle: 'longbow', attackSpeed: 6, attackRange: 10, metalTier: 'wood', equipMeshId: 'wpn_longbow', reqLevels: { ranged: 30 }, bonuses: { rangedAtk: 29 } });
addExpItem({ id: 'coif', name: 'Coif', examine: 'A sturdy leather ranger headgear.', stackable: false, weightKg: 0.9, value: 200, equipSlot: 'head', metalTier: 'leather', equipMeshId: 'helm_cowl', reqLevels: { ranged: 20 }, bonuses: { rangedAtk: 2, stabDef: 4, slashDef: 7, crushDef: 8, magicDef: 4, rangedDef: 6 } });
addExpItem({ id: 'studded_body', name: 'Studded body', examine: 'Leather armour reinforced with steel studs.', stackable: false, weightKg: 5.4, value: 850, equipSlot: 'body', metalTier: 'hard_leather', equipMeshId: 'armor_leather_body', reqLevels: { ranged: 20, defence: 20 }, bonuses: { rangedAtk: 8, stabDef: 20, slashDef: 25, crushDef: 29, magicDef: 10, rangedDef: 23 } });
addExpItem({ id: 'studded_chaps', name: 'Studded chaps', examine: 'Leather chaps reinforced with steel studs.', stackable: false, weightKg: 4.5, value: 750, equipSlot: 'legs', metalTier: 'hard_leather', equipMeshId: 'armor_leather_chaps', reqLevels: { ranged: 20 }, bonuses: { rangedAtk: 6, stabDef: 10, slashDef: 12, crushDef: 14, magicDef: 6, rangedDef: 10 } });
addExpItem({ id: 'magic_staff', name: 'Magic staff', examine: 'A magical wooden staff.', stackable: false, weightKg: 1.8, value: 200, equipSlot: 'weapon', weaponStyle: 'staff', attackSpeed: 5, metalTier: 'wood', equipMeshId: 'wpn_staff', colorHex: '#6F4C9E', bonuses: { stabAtk: 0, slashAtk: -1, crushAtk: 7, magicAtk: 10, stabDef: 2, slashDef: 3, crushDef: 1, magicDef: 10, meleeStr: 3 } });

// Lumbridge Combat Tutor free training gear
addExpItem({ id: 'training_sword', name: 'Training sword', examine: 'A wooden training sword from Harlan the Melee Tutor.', stackable: false, tradeable: false, noteable: false, weightKg: 1.0, value: 1, equipSlot: 'weapon', weaponStyle: 'sword', attackSpeed: 4, metalTier: 'wood', equipMeshId: 'wpn_sword', bonuses: { stabAtk: 3, slashAtk: 2, meleeStr: 3 } });
addExpItem({ id: 'training_shield', name: 'Training shield', examine: 'A sturdy wooden training shield from Harlan.', stackable: false, tradeable: false, noteable: false, weightKg: 2.0, value: 1, equipSlot: 'shield', metalTier: 'wood', equipMeshId: 'shield_sq', bonuses: { stabDef: 4, slashDef: 5, crushDef: 4, rangedDef: 4 } });
addExpItem({ id: 'training_bow', name: 'Training bow', examine: 'A light practice bow from Nemarti the Ranged Tutor.', stackable: false, tradeable: false, noteable: false, weightKg: 1.2, value: 1, equipSlot: 'weapon', twoHanded: true, weaponStyle: 'shortbow', attackSpeed: 4, attackRange: 7, metalTier: 'wood', equipMeshId: 'wpn_shortbow', bonuses: { rangedAtk: 6 } });
addExpItem({ id: 'training_arrows', name: 'Training arrows', examine: 'Blunted practice arrows for a training bow.', stackable: true, tradeable: false, noteable: false, weightKg: 0, value: 1, equipSlot: 'ammo', metalTier: 'wood', bonuses: { rangedStr: 5 } });

// Blurite (The Knight's Sword) & Barronite Mace (Below Ice Mountain / Camdozaal!)
addExpItem({ id: 'blurite_ore', name: 'Blurite ore', examine: 'A rare shimmering blue ore from the Asgarnian Ice Dungeon.', stackable: false, tradeable: false, noteable: false, weightKg: 2.2, value: 1, colorHex: '#6EA8E8' });
addExpItem({ id: 'blurite_bar', name: 'Blurite bar', examine: 'A bar of luminous blue metal.', stackable: false, tradeable: false, noteable: false, weightKg: 1.8, value: 1, colorHex: '#5A9BE0' });
addExpItem({ id: 'blurite_sword', name: 'Blurite sword', examine: 'A finely forged blue blade made by Thurgo.', stackable: false, tradeable: false, noteable: false, weightKg: 1.8, value: 1, equipSlot: 'weapon', weaponStyle: 'longsword', attackSpeed: 5, metalTier: 'mithril', equipMeshId: 'wpn_longsword', colorHex: '#5A9BE0', bonuses: { stabAtk: 10, slashAtk: 14, crushAtk: -2, meleeStr: 15 } });
addExpItem({ id: 'barronite_deposit', name: 'Barronite deposit', examine: 'Crush this on the Camdozaal crusher anvil to extract Barronite shards.', stackable: false, tradeable: false, noteable: false, weightKg: 1.5, value: 1, colorHex: '#8E6BC9' });
addExpItem({ id: 'barronite_shards', name: 'Barronite shards', examine: 'Glowing violet shards mined in the Ruins of Camdozaal.', stackable: true, tradeable: false, noteable: false, weightKg: 0, value: 1, colorHex: '#9A70DF' });
addExpItem({ id: 'barronite_head', name: 'Barronite head', examine: 'An ancient violet mace head from Camdozaal.', stackable: false, tradeable: false, noteable: false, weightKg: 1.0, value: 1, colorHex: '#9A70DF' });
addExpItem({ id: 'barronite_handle', name: 'Barronite handle', examine: 'A carved stone mace handle from Camdozaal.', stackable: false, tradeable: false, noteable: false, weightKg: 0.8, value: 1, colorHex: '#7A6B94' });
addExpItem({ id: 'barronite_guard', name: 'Barronite guard', examine: 'An ornate metal mace guard dropped by Camdozaal golems.', stackable: false, tradeable: false, noteable: false, weightKg: 0.6, value: 1, colorHex: '#B69CE0' });
addExpItem({ id: 'barronite_mace', name: 'Barronite mace', examine: 'An ancient F2P crush weapon forged in Camdozaal (+15% vs Golems!).', stackable: false, tradeable: false, noteable: false, weightKg: 1.8, value: 45000, equipSlot: 'weapon', weaponStyle: 'mace', attackSpeed: 4, metalTier: 'rune', equipMeshId: 'wpn_mace', colorHex: '#8C62D6', reqLevels: { attack: 40 }, bonuses: { stabAtk: 24, slashAtk: -2, crushAtk: 40, meleeStr: 40, prayer: 2 } });

// Stronghold of Security Boots & Skull Sceptre
addExpItem({ id: 'fancy_boots', name: 'Fancy boots', examine: 'Colourful boots claimed from the Cradle of Life.', stackable: false, tradeable: false, noteable: false, weightKg: 0.9, value: 100, equipSlot: 'feet', metalTier: 'none', equipMeshId: 'boots_fancy', colorHex: '#E04D8A', bonuses: { magicAtk: -3, stabDef: 1, slashDef: 1, crushDef: 1, rangedDef: 2 } });
addExpItem({ id: 'fighting_boots', name: 'Fighting boots', examine: 'Spiked warrior boots claimed from the Cradle of Life.', stackable: false, tradeable: false, noteable: false, weightKg: 0.9, value: 100, equipSlot: 'feet', metalTier: 'none', equipMeshId: 'boots_fighting', colorHex: '#2FA3A8', bonuses: { magicAtk: -3, stabDef: 1, slashDef: 1, crushDef: 1, rangedDef: 2 } });
addExpItem({ id: 'right_skull_half', name: 'Right skull half', examine: 'Half of a weathered skull dropped by Minotaurs.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#DDD8C8' });
addExpItem({ id: 'left_skull_half', name: 'Left skull half', examine: 'Half of a weathered skull dropped by Ankous.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#DDD8C8' });
addExpItem({ id: 'top_of_sceptre', name: 'Top of sceptre', examine: 'The carved upper half of a runed sceptre.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#8F8B82' });
addExpItem({ id: 'bottom_of_sceptre', name: 'Bottom of sceptre', examine: 'The carved lower half of a runed sceptre.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#8F8B82' });
addExpItem({ id: 'strange_skull', name: 'Strange skull', examine: 'Two halves of a skull fitted together.', stackable: false, tradeable: false, noteable: false, weightKg: 1.0, value: 1, colorHex: '#E5E0CE' });
addExpItem({ id: 'runed_sceptre', name: 'Runed sceptre', examine: 'A headless runed sceptre.', stackable: false, tradeable: false, noteable: false, weightKg: 1.0, value: 1, colorHex: '#7A766E' });
addExpItem({ id: 'skull_sceptre', name: 'Skull sceptre', examine: 'Teleports you to Barbarian Village (5 charges).', stackable: false, tradeable: false, noteable: false, weightKg: 1.8, value: 100, equipSlot: 'weapon', weaponStyle: 'staff', attackSpeed: 4, metalTier: 'none', equipMeshId: 'wpn_skull_sceptre', colorHex: '#CFC9B6', bonuses: { crushAtk: 11, magicAtk: 4, magicDef: 4, meleeStr: 12 } });
addExpItem({ id: 'skull_sceptre_i', name: 'Skull sceptre (i)', examine: 'An imbued Skull sceptre that does not crumble when uncharged.', stackable: false, tradeable: false, noteable: false, weightKg: 1.8, value: 100, equipSlot: 'weapon', weaponStyle: 'staff', attackSpeed: 4, metalTier: 'none', equipMeshId: 'wpn_skull_sceptre', colorHex: '#9AE3E8', bonuses: { crushAtk: 11, magicAtk: 4, magicDef: 4, meleeStr: 12 } });

// Keys, Chronicle & Explorer's Ring
addExpItem({ id: 'brass_key', name: 'Brass key', examine: 'Unlocks the hut west of Varrock leading into Edgeville Dungeon.', stackable: false, weightKg: 0.01, value: 25, colorHex: '#C99B3B' });
addExpItem({ id: 'dusty_key', name: 'Dusty key', examine: 'An old dungeon key.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#8C8478' });
addExpItem({ id: 'maze_key', name: 'Maze key', examine: 'Unlocks the front door of Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#B88948' });
addExpItem({ id: 'red_key', name: 'Red key', examine: 'A red key from Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#CC2B2B' });
addExpItem({ id: 'orange_key', name: 'Orange key', examine: 'An orange key from Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#E07A1F' });
addExpItem({ id: 'yellow_key', name: 'Yellow key', examine: 'A yellow key from Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#E6CC29' });
addExpItem({ id: 'blue_key', name: 'Blue key', examine: 'A blue key from Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#2E6BD1' });
addExpItem({ id: 'magenta_key', name: 'Magenta key', examine: 'Dropped by Melzar the Mad.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#C238B2' });
addExpItem({ id: 'green_key', name: 'Green key', examine: 'Opens the final map chest in Melzar\'s Maze.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#2FA84F' });
addExpItem({ id: 'chronicle', name: 'Chronicle', examine: 'A leather-bound book sold by Diango. Charge with Teleport cards to teleport near the Champions\' Guild!', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 300, equipSlot: 'shield', metalTier: 'leather', equipMeshId: 'shield_wood', colorHex: '#6E4226' });
addExpItem({ id: 'teleport_card', name: 'Teleport card', examine: 'Use on a Chronicle to add a Champions\' Guild teleport charge.', stackable: true, noteable: false, weightKg: 0, value: 150, colorHex: '#E8D9B0' });
addExpItem({ id: 'explorers_ring_1', name: "Explorer's ring 1", examine: 'A ring of Lumbridge & Draynor (+1 Prayer, 50% Run Energy restore!).', stackable: false, tradeable: false, noteable: false, weightKg: 0, value: 100, equipSlot: 'ring', metalTier: 'gold', colorHex: '#64B85A', bonuses: { prayer: 1 } });

// ============================================================================
// 5. WATER CONTAINERS, COOKING INGREDIENTS, PIES, CAKES, PIZZAS, KEBABS & ALES
// ============================================================================
addExpItem({ id: 'jug', name: 'Jug', examine: 'An empty clay jug.', stackable: false, weightKg: 0.5, value: 1, colorHex: '#B87C4B' });
addExpItem({ id: 'jug_of_water', name: 'Jug of water', examine: 'A jug filled with fresh water.', stackable: false, weightKg: 1.0, value: 1, colorHex: '#5EA6D8' });
addExpItem({ id: 'bowl', name: 'Bowl', examine: 'Useful for mixing stews.', stackable: false, weightKg: 0.5, value: 4, colorHex: '#A87042' });
addExpItem({ id: 'bowl_of_water', name: 'Bowl of water', examine: 'A clay bowl filled with water.', stackable: false, weightKg: 1.0, value: 4, colorHex: '#5EA6D8' });
addExpItem({ id: 'vial_of_water', name: 'Vial of water', examine: 'A glass vial filled with water.', stackable: false, weightKg: 0.05, value: 2, colorHex: '#7CC6F2' });
addExpItem({ id: 'pie_dish', name: 'Pie dish', examine: 'A shallow ceramic dish for baking pies.', stackable: false, weightKg: 0.3, value: 3, colorHex: '#B88454' });
addExpItem({ id: 'beer_glass', name: 'Beer glass', examine: 'I need to fill this with beer.', stackable: false, weightKg: 0.1, value: 2, colorHex: '#D8E6EC' });
addExpItem({ id: 'empty_cup', name: 'Empty cup', examine: 'An empty teacup.', stackable: false, weightKg: 0.1, value: 2, colorHex: '#E0D6C5' });

addExpItem({ id: 'raw_pike', name: 'Raw pike', examine: 'I should try cooking this.', stackable: false, weightKg: 0.3, value: 25, colorHex: '#5E8878' });
addExpItem({ id: 'pike', name: 'Pike', examine: 'A freshly cooked river pike.', stackable: false, weightKg: 0.3, value: 25, healAmount: 8, colorHex: '#9C7850' });
addExpItem({ id: 'burnt_fish', name: 'Burnt fish', examine: 'Oops! Charred beyond recognition.', stackable: false, weightKg: 0.3, value: 1, colorHex: '#2A2826' });
addExpItem({ id: 'pastry_dough', name: 'Pastry dough', examine: 'Use on a pie dish to make a pie shell.', stackable: false, weightKg: 0.2, value: 2, colorHex: '#E8D9B5' });
addExpItem({ id: 'pie_shell', name: 'Pie shell', examine: 'Ready for a tasty pie filling.', stackable: false, weightKg: 0.5, value: 4, colorHex: '#DFC592' });
addExpItem({ id: 'pizza_base', name: 'Pizza base', examine: 'Add tomato and cheese to finish the pizza.', stackable: false, weightKg: 0.3, value: 4, colorHex: '#EAD7A8' });
addExpItem({ id: 'incomplete_pizza', name: 'Incomplete pizza', examine: 'Needs cheese before baking.', stackable: false, weightKg: 0.4, value: 8, colorHex: '#D4523A' });
addExpItem({ id: 'uncooked_pizza', name: 'Uncooked pizza', examine: 'Bake this on a cooking range!', stackable: false, weightKg: 0.5, value: 14, colorHex: '#E6B84C' });
addExpItem({ id: 'redberries', name: 'Redberries', examine: 'Bright red berries from south-east of Varrock.', stackable: false, weightKg: 0.05, value: 3, colorHex: '#C9242B' });
addExpItem({ id: 'cooking_apple', name: 'Cooking apple', examine: 'A crisp green cooking apple.', stackable: false, weightKg: 0.1, value: 1, healAmount: 2, colorHex: '#7CB83E' });
addExpItem({ id: 'tomato', name: 'Tomato', examine: 'A juicy red tomato.', stackable: false, weightKg: 0.1, value: 4, healAmount: 2, colorHex: '#D13026' });
addExpItem({ id: 'cheese', name: 'Cheese', examine: 'A wedge of cheddar cheese.', stackable: false, weightKg: 0.1, value: 4, healAmount: 2, colorHex: '#F0CC46' });
addExpItem({ id: 'potato', name: 'Potato', examine: 'A freshly dug potato.', stackable: false, weightKg: 0.2, value: 1, healAmount: 1, colorHex: '#B8915C' });
addExpItem({ id: 'grapes', name: 'Grapes', examine: 'Use on a jug of water to ferment wine.', stackable: false, weightKg: 0.1, value: 1, colorHex: '#763B9E' });
addExpItem({ id: 'unfermented_wine', name: 'Unfermented wine', examine: 'Give this a few seconds to ferment into wine.', stackable: false, tradeable: false, noteable: false, weightKg: 1.0, value: 1, colorHex: '#9448B8' });
addExpItem({ id: 'jug_of_bad_wine', name: 'Jug of bad wine', examine: 'Ugh, this wine turned to vinegar.', stackable: false, weightKg: 1.0, value: 1, healAmount: 0, edibleNextItemId: 'jug', colorHex: '#6E5266' });
addExpItem({ id: 'chocolate_bar', name: 'Chocolate bar', examine: 'Sweet dark chocolate. Heals 3 HP.', stackable: false, weightKg: 0.1, value: 10, healAmount: 3, colorHex: '#5C331A' });
addExpItem({ id: 'chocolate_dust', name: 'Chocolate dust', examine: 'Ground chocolate ready for cakes or potions.', stackable: false, weightKg: 0.05, value: 10, colorHex: '#6E3F22' });

addExpItem({ id: 'uncooked_berry_pie', name: 'Uncooked berry pie', examine: 'Bake this on a range to make a Redberry pie.', stackable: false, weightKg: 0.5, value: 12, colorHex: '#C92E3B' });
addExpItem({ id: 'redberry_pie', name: 'Redberry pie', examine: 'Thurgo\'s absolute favourite pie! (Heals 5x2)', stackable: false, weightKg: 0.5, value: 12, healAmount: 5, edibleNextItemId: 'half_redberry_pie', colorHex: '#B52432' });
addExpItem({ id: 'half_redberry_pie', name: 'Half a redberry pie', examine: 'Half a delicious redberry pie.', stackable: false, weightKg: 0.3, value: 6, healAmount: 5, edibleNextItemId: 'pie_dish', colorHex: '#B52432' });
addExpItem({ id: 'uncooked_meat_pie', name: 'Uncooked meat pie', examine: 'Bake this on a range.', stackable: false, weightKg: 0.5, value: 15, colorHex: '#9E5C3A' });
addExpItem({ id: 'uncooked_apple_pie', name: 'Uncooked apple pie', examine: 'Bake this on a range.', stackable: false, weightKg: 0.5, value: 18, colorHex: '#A2B84A' });
addExpItem({ id: 'uncooked_stew', name: 'Uncooked stew', examine: 'Cook this on a fire or range.', stackable: false, weightKg: 1.0, value: 20, colorHex: '#8C6239' });
addExpItem({ id: 'uncooked_cake', name: 'Uncooked cake', examine: 'Bake this on a cooking range!', stackable: false, weightKg: 0.6, value: 50, colorHex: '#F0DFA8' });
addExpItem({ id: 'meat_pizza', name: 'Meat pizza', examine: 'A pizza topped with cooked meat (Heals 8x2).', stackable: false, weightKg: 0.6, value: 50, healAmount: 8, edibleNextItemId: 'half_meat_pizza', colorHex: '#B84A2E' });
addExpItem({ id: 'half_meat_pizza', name: '1/2 meat pizza', examine: 'Half a meat pizza.', stackable: false, weightKg: 0.3, value: 25, healAmount: 8, colorHex: '#B84A2E' });
addExpItem({ id: 'chocolate_cake', name: 'Chocolate cake', examine: 'A rich chocolate cake (Heals 5x3).', stackable: false, weightKg: 0.5, value: 70, healAmount: 5, edibleNextItemId: 'chocolate_cake_2_3', colorHex: '#593018' });
addExpItem({ id: 'chocolate_cake_2_3', name: '2/3 chocolate cake', examine: 'Two thirds of a chocolate cake.', stackable: false, weightKg: 0.35, value: 46, healAmount: 5, edibleNextItemId: 'chocolate_slice', colorHex: '#593018' });

// Kebab & Authentic F2P Pub Ales
addExpItem({ id: 'kebab', name: 'Kebab', examine: 'A spicy meat kebab from Karim in Al Kharid. Unpredictable healing!', stackable: false, weightKg: 0.2, value: 1, healAmount: 8, colorHex: '#B86A35' });
addExpItem({ id: 'asgarnian_ale', name: 'Asgarnian ale', examine: 'A hearty Falador ale (+2 Strength, -4 Attack).', stackable: false, weightKg: 0.3, value: 3, healAmount: 2, edibleNextItemId: 'beer_glass', edibleBoost: { skill: 'strength', amount: 2 }, colorHex: '#D1932C' });
addExpItem({ id: 'wizards_mind_bomb', name: "Wizard's mind bomb", examine: 'A sparkling brew that boosts Magic (+2/+3 Magic, drains melee).', stackable: false, weightKg: 0.3, value: 3, healAmount: 1, edibleNextItemId: 'beer_glass', edibleBoost: { skill: 'magic', amount: 2 }, colorHex: '#56A8E8' });
addExpItem({ id: 'dwarven_stout', name: 'Dwarven stout', examine: 'A dark dwarven brew (+1 Mining & Smithing, drains melee).', stackable: false, weightKg: 0.3, value: 3, healAmount: 1, edibleNextItemId: 'beer_glass', edibleBoost: { skill: 'mining', amount: 1 }, colorHex: '#4A321E' });
addExpItem({ id: 'spinach_roll', name: 'Spinach roll', examine: 'A leafy baked roll.', stackable: false, weightKg: 0.2, value: 2, healAmount: 2, colorHex: '#4E8F3A' });
addExpItem({ id: 'steak_sandwich', name: 'Steak sandwich', examine: 'A hearty sandwich favourite of Marley.', stackable: false, weightKg: 0.3, value: 10, healAmount: 6, colorHex: '#9E582C' });

// Camdozaal Sacred Fish (Below Ice Mountain)
addExpItem({ id: 'raw_guppy', name: 'Raw guppy', examine: 'A tiny glowing cave fish from Camdozaal.', stackable: false, tradeable: false, noteable: false, weightKg: 0.1, value: 1, colorHex: '#6BB8D6' });
addExpItem({ id: 'guppy', name: 'Guppy', examine: 'A cooked cave guppy.', stackable: false, tradeable: false, noteable: false, weightKg: 0.1, value: 1, healAmount: 3, colorHex: '#8CC4D6' });
addExpItem({ id: 'raw_cavefish', name: 'Raw cavefish', examine: 'A pale subterranean fish from Camdozaal.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#7A9CB8' });
addExpItem({ id: 'cavefish', name: 'Cavefish', examine: 'A cooked cavefish.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, healAmount: 6, colorHex: '#9EB8CC' });
addExpItem({ id: 'raw_tetra', name: 'Raw tetra', examine: 'A luminous Camdozaal tetra.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#5CC9B0' });
addExpItem({ id: 'tetra', name: 'Tetra', examine: 'A cooked Camdozaal tetra.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, healAmount: 9, colorHex: '#7CD6C0' });
addExpItem({ id: 'raw_catfish', name: 'Raw catfish', examine: 'A whiskered Camdozaal catfish.', stackable: false, tradeable: false, noteable: false, weightKg: 0.3, value: 1, colorHex: '#6E7A94' });
addExpItem({ id: 'catfish', name: 'Catfish', examine: 'A cooked Camdozaal catfish.', stackable: false, tradeable: false, noteable: false, weightKg: 0.3, value: 1, healAmount: 11, colorHex: '#919EB8' });

// ============================================================================
// 6. POTTERY, MOULDS & COMPLETE F2P GOLD / SILVER / GEM JEWELLERY
// ============================================================================
addExpItem({ id: 'soft_clay', name: 'Soft clay', examine: 'Moist clay ready for a potter\'s wheel or key impression.', stackable: false, weightKg: 0.8, value: 4, colorHex: '#A68868' });
addExpItem({ id: 'unfired_pot', name: 'Unfired pot', examine: 'Fire this in a pottery oven.', stackable: false, weightKg: 0.5, value: 1, colorHex: '#9C8062' });
addExpItem({ id: 'unfired_pie_dish', name: 'Unfired pie dish', examine: 'Fire this in a pottery oven.', stackable: false, weightKg: 0.4, value: 2, colorHex: '#9C8062' });
addExpItem({ id: 'unfired_bowl', name: 'Unfired bowl', examine: 'Fire this in a pottery oven.', stackable: false, weightKg: 0.6, value: 3, colorHex: '#9C8062' });

addExpItem({ id: 'ring_mould', name: 'Ring mould', examine: 'Used to make gold and gem rings at a furnace.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#8C7B6B' });
addExpItem({ id: 'necklace_mould', name: 'Necklace mould', examine: 'Used to make gold and gem necklaces at a furnace.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#8C7B6B' });
addExpItem({ id: 'amulet_mould', name: 'Amulet mould', examine: 'Used to make unstrung gold and gem amulets at a furnace.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#8C7B6B' });
addExpItem({ id: 'holy_mould', name: 'Holy mould', examine: 'Used to cast silver symbols of Saradomin.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#8C7B6B' });
addExpItem({ id: 'unholy_mould', name: 'Unholy mould', examine: 'Used to cast silver symbols of Zamorak.', stackable: false, weightKg: 0.1, value: 5, colorHex: '#7A5A5A' });

addExpItem({ id: 'gold_necklace', name: 'Gold necklace', examine: 'A gleaming gold necklace.', stackable: false, weightKg: 0.05, value: 450, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#E0B234' });
addExpItem({ id: 'gold_amulet_u', name: 'Gold amulet (u)', examine: 'Needs a ball of wool to string it.', stackable: false, weightKg: 0.05, value: 350, metalTier: 'gold', colorHex: '#E0B234' });
addExpItem({ id: 'gold_amulet', name: 'Gold amulet', examine: 'A strung gold amulet.', stackable: false, weightKg: 0.05, value: 350, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#E0B234' });
addExpItem({ id: 'sapphire_necklace', name: 'Sapphire necklace', examine: 'A gold necklace set with a sapphire.', stackable: false, weightKg: 0.05, value: 1050, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#3A7AE0' });
addExpItem({ id: 'sapphire_amulet_u', name: 'Sapphire amulet (u)', examine: 'String with wool and enchant with Lvl-1 Enchant.', stackable: false, weightKg: 0.05, value: 900, metalTier: 'gold', colorHex: '#3A7AE0' });
addExpItem({ id: 'sapphire_amulet', name: 'Sapphire amulet', examine: 'Cast Lvl-1 Enchant to make an Amulet of Magic.', stackable: false, weightKg: 0.05, value: 900, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#3A7AE0' });
addExpItem({ id: 'emerald_necklace', name: 'Emerald necklace', examine: 'A gold necklace set with an emerald.', stackable: false, weightKg: 0.05, value: 1475, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#2FA85A' });
addExpItem({ id: 'emerald_amulet_u', name: 'Emerald amulet (u)', examine: 'String with wool and enchant with Lvl-2 Enchant.', stackable: false, weightKg: 0.05, value: 1275, metalTier: 'gold', colorHex: '#2FA85A' });
addExpItem({ id: 'emerald_amulet', name: 'Emerald amulet', examine: 'Cast Lvl-2 Enchant to make an Amulet of Defence.', stackable: false, weightKg: 0.05, value: 1275, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#2FA85A' });
addExpItem({ id: 'ruby_necklace', name: 'Ruby necklace', examine: 'A gold necklace set with a ruby.', stackable: false, weightKg: 0.05, value: 2225, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#D12E3B' });
addExpItem({ id: 'ruby_amulet_u', name: 'Ruby amulet (u)', examine: 'String with wool and enchant with Lvl-3 Enchant.', stackable: false, weightKg: 0.05, value: 2025, metalTier: 'gold', colorHex: '#D12E3B' });
addExpItem({ id: 'ruby_amulet', name: 'Ruby amulet', examine: 'Cast Lvl-3 Enchant to make an Amulet of Strength.', stackable: false, weightKg: 0.05, value: 2025, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#D12E3B' });
addExpItem({ id: 'diamond_necklace', name: 'Diamond necklace', examine: 'A gold necklace set with a diamond.', stackable: false, weightKg: 0.05, value: 3825, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#E8F2FA' });
addExpItem({ id: 'diamond_amulet_u', name: 'Diamond amulet (u)', examine: 'String with wool and enchant with Lvl-4 Enchant.', stackable: false, weightKg: 0.05, value: 3525, metalTier: 'gold', colorHex: '#E8F2FA' });
addExpItem({ id: 'diamond_amulet', name: 'Diamond amulet', examine: 'Cast Lvl-4 Enchant to make an Amulet of Power.', stackable: false, weightKg: 0.05, value: 3525, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#E8F2FA' });
addExpItem({ id: 'ring_of_forging', name: 'Ring of forging', examine: 'Guarantees 100% success when smelting iron ore (140 charges).', stackable: false, weightKg: 0.01, value: 2025, equipSlot: 'ring', metalTier: 'gold', colorHex: '#D93B3B' });
addExpItem({ id: 'unstrung_symbol', name: 'Unstrung symbol', examine: 'String with a ball of wool.', stackable: false, weightKg: 0.1, value: 200, metalTier: 'silver', colorHex: '#D4DCE2' });
addExpItem({ id: 'unblessed_symbol', name: 'Unblessed symbol', examine: 'Ask Brother Jered at Edgeville Monastery to bless it.', stackable: false, weightKg: 0.1, value: 200, equipSlot: 'neck', metalTier: 'silver', equipMeshId: 'amulet', colorHex: '#D4DCE2' });
addExpItem({ id: 'holy_symbol', name: 'Holy symbol', examine: 'A blessed symbol of Saradomin (+8 Prayer bonus!).', stackable: false, weightKg: 0.1, value: 300, equipSlot: 'neck', metalTier: 'silver', equipMeshId: 'amulet', colorHex: '#F2F6FA', bonuses: { stabDef: 2, slashDef: 2, crushDef: 2, magicDef: 2, rangedDef: 2, prayer: 8 } });
addExpItem({ id: 'unstrung_emblem', name: 'Unstrung emblem', examine: 'String with a ball of wool.', stackable: false, weightKg: 0.1, value: 200, metalTier: 'silver', colorHex: '#943030' });
addExpItem({ id: 'unholy_symbol', name: 'Unholy symbol', examine: 'A dark symbol of Zamorak (+8 Prayer, +2 Atk).', stackable: false, weightKg: 0.1, value: 300, equipSlot: 'neck', metalTier: 'silver', equipMeshId: 'amulet', colorHex: '#B82828', bonuses: { stabAtk: 2, slashAtk: 2, crushAtk: 2, magicAtk: 2, rangedAtk: 2, prayer: 8 } });

// ============================================================================
// 7. DYES, RESOURCES, F2P OUTFITS & BEGINNER CLUE UNIQUES
// ============================================================================
addExpItem({ id: 'green_dye', name: 'Green dye', examine: 'A bottle of emerald green dye.', stackable: false, weightKg: 0.05, value: 5, colorHex: '#2FA346' });
addExpItem({ id: 'purple_dye', name: 'Purple dye', examine: 'A bottle of royal purple dye.', stackable: false, weightKg: 0.05, value: 5, colorHex: '#8438C4' });
addExpItem({ id: 'woad_leaf', name: 'Woad leaf', examine: 'Bring two to Aggie in Draynor Village to make Blue dye.', stackable: false, weightKg: 0.02, value: 10, colorHex: '#4674A8' });
addExpItem({ id: 'rope', name: 'Rope', examine: 'A sturdy coil of hemp rope sold by Ned.', stackable: false, weightKg: 0.5, value: 18, colorHex: '#B8965E' });
addExpItem({ id: 'red_spiders_eggs', name: "Red spiders' eggs", examine: 'Gross, wriggling scarlet eggs.', stackable: false, weightKg: 0.05, value: 15, colorHex: '#D13B2E' });
addExpItem({ id: 'unicorn_horn', name: 'Unicorn horn', examine: 'A spiral ivory horn from a unicorn.', stackable: false, weightKg: 0.3, value: 100, colorHex: '#EDE6D4' });
addExpItem({ id: 'bear_fur', name: 'Bear fur', examine: 'Thick brown bear fur. Baraek in Varrock Square buys these!', stackable: false, weightKg: 0.5, value: 12, colorHex: '#6E4C2E' });
addExpItem({ id: 'wine_of_zamorak', name: 'Wine of zamorak', examine: 'A potent dark wine guarded by Zamorakian monks.', stackable: false, weightKg: 0.5, value: 100, colorHex: '#8C1F42' });
addExpItem({ id: 'limestone', name: 'Limestone', examine: 'A pale block of quarried limestone.', stackable: false, weightKg: 2.0, value: 10, colorHex: '#DDD5C4' });
addExpItem({ id: 'maple_logs', name: 'Maple logs', examine: 'Logs cut from a maple tree in Corsair Cove.', stackable: false, weightKg: 2.0, value: 40, firemakingLevel: 45, firemakingXp: 135.0, colorHex: '#A65226' });

addExpItem({ id: 'white_apron', name: 'White apron', examine: 'Required to work in Wydin\'s Food Store backroom.', stackable: false, weightKg: 0.5, value: 2, equipSlot: 'body', metalTier: 'none', equipMeshId: 'torso_vest', colorHex: '#F0ECE4' });
addExpItem({ id: 'brown_apron', name: 'Brown apron', examine: 'Required to enter the Crafting Guild south-west of Falador.', stackable: false, weightKg: 0.5, value: 2, equipSlot: 'body', metalTier: 'none', equipMeshId: 'torso_vest', colorHex: '#7A5434' });
addExpItem({ id: 'pink_skirt', name: 'Pink skirt', examine: 'A bright pink skirt sold by Thessalia.', stackable: false, weightKg: 0.5, value: 2, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'legs_skirt', colorHex: '#E878A8' });
addExpItem({ id: 'blue_skirt', name: 'Blue skirt', examine: 'A classic blue skirt.', stackable: false, weightKg: 0.5, value: 2, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'legs_skirt', colorHex: '#305CA8' });
addExpItem({ id: 'black_skirt', name: 'Black skirt', examine: 'A dark cloth skirt.', stackable: false, weightKg: 0.5, value: 2, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'legs_skirt', colorHex: '#242428' });
addExpItem({ id: 'zamorak_monk_top', name: 'Zamorak monk top', examine: 'Crimson robes worn by Monks of Zamorak.', stackable: false, weightKg: 1.0, value: 30, equipSlot: 'body', metalTier: 'none', equipMeshId: 'robe_top', colorHex: '#8C1D24', bonuses: { magicAtk: 2, magicDef: 2, prayer: 3 } });
addExpItem({ id: 'zamorak_monk_bottom', name: 'Zamorak monk bottom', examine: 'Crimson robe bottoms worn by Monks of Zamorak.', stackable: false, weightKg: 1.0, value: 25, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'robe_bottom', colorHex: '#8C1D24', bonuses: { magicAtk: 1, magicDef: 1, prayer: 3 } });
addExpItem({ id: 'shade_robe_top', name: 'Shade robe top', examine: 'Ghostly tattered robes dropped by Shades.', stackable: false, weightKg: 0.4, value: 30, equipSlot: 'body', metalTier: 'none', equipMeshId: 'robe_top', colorHex: '#3A3A44', bonuses: { prayer: 5 } });
addExpItem({ id: 'shade_robe_bottom', name: 'Shade robe', examine: 'Ghostly tattered robe bottoms dropped by Shades.', stackable: false, weightKg: 0.4, value: 30, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'robe_bottom', colorHex: '#3A3A44', bonuses: { prayer: 4 } });
addExpItem({ id: 'shaman_mask', name: 'Shaman mask', examine: 'An ultra-rare wooden mask dropped by Ogress Shamans!', stackable: false, weightKg: 0.4, value: 1200, equipSlot: 'head', metalTier: 'wood', equipMeshId: 'helm_barrows', colorHex: '#6E8F4E', bonuses: { magicAtk: 3, magicDef: 3 } });
addExpItem({ id: 'green_cape', name: 'Green cape', examine: 'A vibrant green cloth cape.', stackable: false, weightKg: 0.4, value: 18, equipSlot: 'cape', metalTier: 'none', equipMeshId: 'cape_classic', colorHex: '#2B8C3E', bonuses: { stabDef: 1, slashDef: 2, crushDef: 2, magicDef: 1 } });
addExpItem({ id: 'yellow_cape', name: 'Yellow cape', examine: 'A bright yellow cloth cape.', stackable: false, weightKg: 0.4, value: 18, equipSlot: 'cape', metalTier: 'none', equipMeshId: 'cape_classic', colorHex: '#E0C42E', bonuses: { stabDef: 1, slashDef: 2, crushDef: 2, magicDef: 1 } });
addExpItem({ id: 'orange_cape', name: 'Orange cape', examine: 'A fiery orange cloth cape.', stackable: false, weightKg: 0.4, value: 18, equipSlot: 'cape', metalTier: 'none', equipMeshId: 'cape_classic', colorHex: '#DE7422', bonuses: { stabDef: 1, slashDef: 2, crushDef: 2, magicDef: 1 } });
addExpItem({ id: 'purple_cape', name: 'Purple cape', examine: 'A regal purple cloth cape.', stackable: false, weightKg: 0.4, value: 18, equipSlot: 'cape', metalTier: 'none', equipMeshId: 'cape_classic', colorHex: '#7A34B8', bonuses: { stabDef: 1, slashDef: 2, crushDef: 2, magicDef: 1 } });

// Missing Authentic Beginner Clue Uniques + Strange Device
addExpItem({ id: 'frog_slippers', name: 'Frog slippers', examine: 'Cosy green amphibious footwear from Beginner Treasure Trails.', stackable: false, weightKg: 0.2, value: 350, equipSlot: 'feet', metalTier: 'none', colorHex: '#52A842' });
addExpItem({ id: 'bear_feet', name: 'Bear feet', examine: 'Furry bear-paw slippers.', stackable: false, weightKg: 0.3, value: 350, equipSlot: 'feet', metalTier: 'none', colorHex: '#7A5230' });
addExpItem({ id: 'jester_cape', name: 'Jester cape', examine: 'A colourful jester\'s cape with bells.', stackable: false, weightKg: 0.4, value: 400, equipSlot: 'cape', metalTier: 'none', equipMeshId: 'cape_classic', colorHex: '#D93B52', bonuses: { stabDef: 1, slashDef: 2, crushDef: 2, magicDef: 1 } });
addExpItem({ id: 'amulet_of_defence_t', name: 'Amulet of defence (t)', examine: 'A trimmed Amulet of Defence.', stackable: false, weightKg: 0.05, value: 1275, equipSlot: 'neck', metalTier: 'gold', equipMeshId: 'amulet', colorHex: '#3AC96A', bonuses: { stabDef: 7, slashDef: 7, crushDef: 7, magicDef: 7, rangedDef: 7 } });
addExpItem({ id: 'sandwich_lady_top', name: 'Sandwich lady top', examine: 'Freshest bakery uniform in Gielinor.', stackable: false, weightKg: 0.6, value: 300, equipSlot: 'body', metalTier: 'none', equipMeshId: 'torso_shirt', colorHex: '#E0C882' });
addExpItem({ id: 'sandwich_lady_bottom', name: 'Sandwich lady bottom', examine: 'Matches the Sandwich lady top.', stackable: false, weightKg: 0.5, value: 300, equipSlot: 'legs', metalTier: 'none', equipMeshId: 'legs_skirt', colorHex: '#6A4E3B' });
addExpItem({ id: 'rune_scimitar_guthix', name: 'Rune scimitar (Guthix)', examine: 'A rune scimitar blessed with a Guthix ornament kit.', stackable: false, weightKg: 1.8, value: 25600, equipSlot: 'weapon', weaponStyle: 'scimitar', attackSpeed: 4, metalTier: 'rune', equipMeshId: 'wpn_scimitar', colorHex: '#2E9E58', reqLevels: { attack: 40 }, bonuses: { stabAtk: 7, slashAtk: 45, crushAtk: -2, slashDef: 1, meleeStr: 44 } });
addExpItem({ id: 'rune_scimitar_saradomin', name: 'Rune scimitar (Saradomin)', examine: 'A rune scimitar blessed with a Saradomin ornament kit.', stackable: false, weightKg: 1.8, value: 25600, equipSlot: 'weapon', weaponStyle: 'scimitar', attackSpeed: 4, metalTier: 'rune', equipMeshId: 'wpn_scimitar', colorHex: '#3A7AE8', reqLevels: { attack: 40 }, bonuses: { stabAtk: 7, slashAtk: 45, crushAtk: -2, slashDef: 1, meleeStr: 44 } });
addExpItem({ id: 'rune_scimitar_zamorak', name: 'Rune scimitar (Zamorak)', examine: 'A rune scimitar blessed with a Zamorak ornament kit.', stackable: false, weightKg: 1.8, value: 25600, equipSlot: 'weapon', weaponStyle: 'scimitar', attackSpeed: 4, metalTier: 'rune', equipMeshId: 'wpn_scimitar', colorHex: '#C92B2B', reqLevels: { attack: 40 }, bonuses: { stabAtk: 7, slashAtk: 45, crushAtk: -2, slashDef: 1, meleeStr: 44 } });
addExpItem({ id: 'strange_device', name: 'Strange device', examine: 'Feel this device from Reldo to locate Hot & Cold beginner clue dig spots.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#7A9EC4' });

// ============================================================================
// 8. ALL 10 MISSING F2P QUEST ITEMS (+ DRAGON SLAYER ELVARG'S HEAD)
// ============================================================================
// Dragon Slayer I
addExpItem({ id: 'elvargs_head', name: "Elvarg's head", examine: 'Proof that you have slain the dreaded green dragon of Crandor!', stackable: false, tradeable: false, noteable: false, weightKg: 3.0, value: 1, colorHex: '#2E7D38' });

// 13. Shield of Arrav
addExpItem({ id: 'shield_of_arrav_book', name: 'Book', examine: 'The Shield of Arrav — a historical treatise from Varrock Library.', stackable: false, tradeable: false, noteable: false, weightKg: 0.3, value: 1, colorHex: '#8C4E2C' });
addExpItem({ id: 'intel_report', name: 'Intel report', examine: 'Stolen Phoenix Gang intelligence dropped by Jonny the Beard.', stackable: false, tradeable: false, noteable: false, weightKg: 0.05, value: 1, colorHex: '#E0D6B8' });
addExpItem({ id: 'weapon_store_key', name: 'Weapon store key', examine: 'Unlocks the Phoenix Gang weapon storeroom in south Varrock.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#B89B54' });
addExpItem({ id: 'phoenix_crossbow', name: 'Phoenix crossbow', examine: 'A contraband crossbow stolen from the Phoenix Gang storeroom.', stackable: false, tradeable: false, noteable: false, weightKg: 1.5, value: 1, colorHex: '#9E3A24' });
addExpItem({ id: 'arrav_shield_left', name: 'Broken shield (left)', examine: 'The left half of the legendary Shield of Arrav.', stackable: false, tradeable: true, noteable: false, weightKg: 1.5, value: 1, colorHex: '#B59B42' });
addExpItem({ id: 'arrav_shield_right', name: 'Broken shield (right)', examine: 'The right half of the legendary Shield of Arrav.', stackable: false, tradeable: true, noteable: false, weightKg: 1.5, value: 1, colorHex: '#B59B42' });
addExpItem({ id: 'arrav_cert_left', name: 'Certificate (left)', examine: 'Half of Curator Haig Halen\'s reward certificate.', stackable: false, tradeable: true, noteable: false, weightKg: 0.01, value: 1, colorHex: '#E8DFC5' });
addExpItem({ id: 'arrav_cert_right', name: 'Certificate (right)', examine: 'Half of Curator Haig Halen\'s reward certificate.', stackable: false, tradeable: true, noteable: false, weightKg: 0.01, value: 1, colorHex: '#E8DFC5' });
addExpItem({ id: 'arrav_certificate', name: 'Certificate', examine: 'Deliver this signed certificate to King Roald for 600 coins!', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#F2E6B6' });

// 14. Prince Ali Rescue
addExpItem({ id: 'soft_clay_imprint', name: 'Key print', examine: 'An impression of Lady Keli\'s jail key pressed into soft clay.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#A68868' });
addExpItem({ id: 'bronze_key', name: 'Bronze key', examine: 'A duplicate of Lady Keli\'s Draynor Jail key forged by Osman.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#B87635' });
addExpItem({ id: 'skin_paste', name: 'Paste', examine: 'Skin-tone disguise paste brewed by Aggie.', stackable: false, tradeable: false, noteable: false, weightKg: 0.1, value: 1, colorHex: '#D8B28E' });
addExpItem({ id: 'wig', name: 'Wig', examine: 'A plain woollen wig crafted by Ned. Dye it yellow!', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#D6D2C8' });
addExpItem({ id: 'blonde_wig', name: 'Blonde wig', examine: 'A bright blonde wig to disguise Prince Ali as Lady Keli.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#E8CE52' });

// 15. Black Knights' Fortress
addExpItem({ id: 'draynor_cabbage', name: 'Cabbage (Draynor)', examine: 'A cabbage grown at Draynor Manor — tastes oddly magical and heals 2 HP.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, healAmount: 2, colorHex: '#52A84E' });

// 16. Witch's Potion
addExpItem({ id: 'eye_of_newt', name: 'Eye of newt', examine: 'A pickled amphibian eye sold by Betty in Port Sarim.', stackable: false, weightKg: 0.05, value: 3, colorHex: '#D4B638' });
addExpItem({ id: 'rats_tail', name: "Rat's tail", examine: 'A twitchy grey tail dropped by a rat during Witch\'s Potion.', stackable: false, tradeable: false, noteable: false, weightKg: 0.05, value: 1, colorHex: '#8E7A74' });

// 17. The Knight's Sword
addExpItem({ id: 'sword_portrait', name: 'Portrait', examine: 'A detailed oil painting of Sir Vyvin\'s family sword.', stackable: false, tradeable: false, noteable: false, weightKg: 0.4, value: 1, colorHex: '#B88E4A' });

// 18. Pirate's Treasure
addExpItem({ id: 'chest_key', name: 'Chest key', examine: 'Redbeard Frank\'s key to One-Eyed Hector\'s chest in the Blue Moon Inn.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#C49A3E' });
addExpItem({ id: 'pirate_message', name: 'Pirate message', examine: 'Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#DFD2B0' });

// 19. Misthalin Mystery
addExpItem({ id: 'manor_key', name: 'Manor key', examine: 'Unlocks Abigale\'s spooky island manor.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#9E968A' });
addExpItem({ id: 'ruby_key', name: 'Ruby key', examine: 'A crimson key recovered from the rainwater barrel.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#D12E3B' });
addExpItem({ id: 'emerald_key', name: 'Emerald key', examine: 'A green key hidden inside the manor piano.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#2FA85A' });
addExpItem({ id: 'sapphire_key', name: 'Sapphire key', examine: 'A blue key found inside the study fireplace.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#3A7AE0' });
addExpItem({ id: 'hand_mirror', name: 'Hand mirror', examine: 'Polished silver glass capable of reflecting magic!', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#D8ECF5' });
addExpItem({ id: 'barrel_key', name: 'Barrel key', examine: 'A rusted key discovered beside the manor fountain.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#8C6E4A' });
addExpItem({ id: 'killers_knife', name: "Killer's knife", examine: 'A clue left behind in Abigale\'s manor.', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#8E8E96' });

// 20. The Corsair Curse
addExpItem({ id: 'ogre_artefact', name: 'Ogre artefact', examine: 'A strange carved relic stolen from Corsair Cove.', stackable: false, tradeable: false, noteable: false, weightKg: 0.8, value: 1, colorHex: '#7A8C54' });
addExpItem({ id: 'clockwork_doll', name: 'Clockwork doll', examine: 'Gnocci\'s suspicious clockwork ogre doll.', stackable: false, tradeable: false, noteable: false, weightKg: 0.4, value: 1, colorHex: '#9E7648' });
addExpItem({ id: 'corsair_telescope', name: 'Telescope lens', examine: 'Used to inspect Ithoi\'s beachside lookout.', stackable: false, tradeable: false, noteable: false, weightKg: 0.3, value: 1, colorHex: '#B89B48' });

// 21. X Marks the Spot
addExpItem({ id: 'treasure_scroll', name: 'Treasure scroll', examine: 'A cryptic scroll from Veos pointing to buried treasure in Misthalin.', stackable: false, tradeable: false, noteable: false, weightKg: 0.01, value: 1, colorHex: '#E8D9B5' });
addExpItem({ id: 'ancient_casket', name: 'Ancient casket', examine: 'An ornate buried casket unearthed in Draynor Village.', stackable: false, tradeable: false, noteable: false, weightKg: 1.5, value: 1, colorHex: '#C4963A' });
addExpItem({ id: 'mysterious_orb', name: 'Mysterious orb', examine: 'A faintly glowing orb found inside the Draynor pig pen.', stackable: false, tradeable: false, noteable: false, weightKg: 0.5, value: 1, colorHex: '#68A8E0' });
addExpItem({ id: 'antique_lamp_300', name: 'Antique lamp', examine: 'Rub this lamp to gain 300 XP in any F2P skill!', stackable: false, tradeable: false, noteable: false, weightKg: 0.2, value: 1, colorHex: '#E6B838' });

// 22. Below Ice Mountain
addExpItem({ id: 'mind_core', name: 'Mind core', examine: 'Dropped by Mind Golems inside the Ruins of Camdozaal.', stackable: true, tradeable: false, noteable: false, weightKg: 0, value: 1, colorHex: '#E08636' });
addExpItem({ id: 'body_core', name: 'Body core', examine: 'Dropped by Body Golems inside the Ruins of Camdozaal.', stackable: true, tradeable: false, noteable: false, weightKg: 0, value: 1, colorHex: '#4E62B8' });
addExpItem({ id: 'chaos_core', name: 'Chaos core', examine: 'Dropped by Chaos Golems inside the Ruins of Camdozaal.', stackable: true, tradeable: false, noteable: false, weightKg: 0, value: 1, colorHex: '#C9422E' });

// Materialize immutable ItemDef[] starting cleanly at numericId = 501 (existing items occupy 1..476)
export const F2P_EXPANSION_START_NUMERIC_ID = 501;

export const F2P_EXPANSION_ITEMS: readonly ItemDef[] = RAW_EXPANSION_ITEMS.map((raw, idx) => {
  const metalTier: MetalTier = raw.metalTier ?? 'none';
  const tradeable = raw.tradeable ?? true;
  const noteable = raw.noteable ?? (!raw.stackable && tradeable);
  const highAlch = Math.floor(raw.value * 0.6);
  const lowAlch = Math.floor(raw.value * 0.4);
  return {
    ...raw,
    numericId: F2P_EXPANSION_START_NUMERIC_ID + idx,
    metalTier,
    tradeable,
    noteable,
    highAlch,
    lowAlch,
    colorHex: raw.colorHex ?? METAL_TIER_COLORS[metalTier],
  };
});

export const F2P_EXPANSION_ITEMS_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  F2P_EXPANSION_ITEMS.map((item) => [item.id, item])
);

// ============================================================================
// 9. AUTHENTIC DATA CORRECTIONS FOR EXISTING shared/items.ts ENTRIES
// ============================================================================
export interface ItemPatch {
  value?: number;
  highAlch?: number;
  lowAlch?: number;
  attackSpeed?: number;
  attackRange?: number;
  infiniteRune?: string | undefined;
  specialAttack?: undefined;
  edibleNextItemId?: string;
  bonuses?: Partial<ItemBonuses>;
  reqLevels?: Partial<Record<SkillId, number>>;
}

export const F2P_EXISTING_ITEM_PATCHES: Record<string, ItemPatch> = {
  // Exact OSRS economy values (fixes 76.8k rune platebody alch exploit!)
  rune_platebody: { value: 65000, highAlch: 39000, lowAlch: 26000 },
  rune_pickaxe: { value: 32000, highAlch: 19200, lowAlch: 12800 },
  // All Maces are 4-tick weapons in OSRS (not 5-tick!)
  bronze_mace: { attackSpeed: 4 },
  iron_mace: { attackSpeed: 4 },
  steel_mace: { attackSpeed: 4 },
  mithril_mace: { attackSpeed: 4 },
  adamant_mace: { attackSpeed: 4 },
  rune_mace: { attackSpeed: 4 },
  // Remove invented F2P Rune Scimitar spec ("Iron Cleave") & fake Bryophyta infinite nature rune
  rune_scimitar: { specialAttack: undefined },
  bryophytas_staff: { infiniteRune: undefined },
  // Exact OSRS Longbow range = 10 tiles, speed = 6 ticks
  longbow: { attackSpeed: 6, attackRange: 10 },
  oak_longbow: { attackSpeed: 6, attackRange: 10 },
  willow_longbow: { attackSpeed: 6, attackRange: 10 },
  // Authentic container returns on Wine, Beer, Tea, Stew, Pies
  jug_of_wine: { edibleNextItemId: 'jug' },
  beer: { edibleNextItemId: 'beer_glass' },
  cup_of_tea: { edibleNextItemId: 'empty_cup' },
  stew: { edibleNextItemId: 'bowl' },
  half_meat_pie: { edibleNextItemId: 'pie_dish' },
  half_apple_pie: { edibleNextItemId: 'pie_dish' },
  // Authentic OSRS Leather & Green D'hide Ranged Attack bonuses
  leather_body: { bonuses: { rangedAtk: 2, stabDef: 8, slashDef: 10, crushDef: 11, magicDef: 4, rangedDef: 8 } },
  hardleather_body: { reqLevels: { defence: 10 }, bonuses: { rangedAtk: 8, stabDef: 15, slashDef: 18, crushDef: 21, magicDef: 6, rangedDef: 16 } },
  green_dhide_vambs: { reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 8, stabDef: 5, slashDef: 4, crushDef: 6, magicDef: 8, rangedDef: 2 } },
  green_dhide_chaps: { reqLevels: { ranged: 40 }, bonuses: { rangedAtk: 8, stabDef: 20, slashDef: 15, crushDef: 22, magicDef: 16, rangedDef: 20 } },
  green_dhide_body: { reqLevels: { ranged: 40, defence: 40 }, bonuses: { rangedAtk: 15, stabDef: 40, slashDef: 32, crushDef: 45, magicDef: 20, rangedDef: 40 } },
};

// Authentic OSRS Bow -> Maximum Allowed Arrow Tier Gate
export const F2P_BOW_MAX_ARROW_TIER: Record<string, readonly string[]> = {
  training_bow: ['training_arrows'],
  shortbow: ['bronze_arrow', 'iron_arrow'],
  longbow: ['bronze_arrow', 'iron_arrow'],
  oak_shortbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow'],
  oak_longbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow'],
  willow_shortbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow'],
  willow_longbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow'],
  maple_shortbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow', 'adamant_arrow'],
  maple_longbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow', 'adamant_arrow'],
  magic_shortbow: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow', 'adamant_arrow', 'rune_arrow'],
};

// ============================================================================
// 10. COMPLETE F2P COOKING, SMELTING, SMITHING, CRAFTING & JEWELLERY RECIPES
// ============================================================================
export const F2P_EXTRA_COOKING_RECIPES: readonly CookingRecipe[] = [
  { id: 'cook_pike', rawItemId: 'raw_pike', cookedItemId: 'pike', burntItemId: 'burnt_fish', reqLevel: 20, xp: 80.0, noBurnFire: 64, noBurnRange: 53 },
  { id: 'cook_redberry_pie', rawItemId: 'uncooked_berry_pie', cookedItemId: 'redberry_pie', burntItemId: 'burnt_bread', reqLevel: 10, xp: 78.0, noBurnFire: 99, noBurnRange: 47, rangeOnly: true },
  { id: 'cook_meat_pie', rawItemId: 'uncooked_meat_pie', cookedItemId: 'meat_pie', burntItemId: 'burnt_bread', reqLevel: 20, xp: 110.0, noBurnFire: 99, noBurnRange: 56, rangeOnly: true },
  { id: 'cook_apple_pie', rawItemId: 'uncooked_apple_pie', cookedItemId: 'apple_pie', burntItemId: 'burnt_bread', reqLevel: 30, xp: 130.0, noBurnFire: 99, noBurnRange: 62, rangeOnly: true },
  { id: 'cook_stew', rawItemId: 'uncooked_stew', cookedItemId: 'stew', burntItemId: 'burnt_meat', reqLevel: 25, xp: 117.0, noBurnFire: 62, noBurnRange: 58 },
  { id: 'cook_plain_pizza', rawItemId: 'uncooked_pizza', cookedItemId: 'plain_pizza', burntItemId: 'burnt_bread', reqLevel: 35, xp: 143.0, noBurnFire: 99, noBurnRange: 68, rangeOnly: true },
  { id: 'cook_cake', rawItemId: 'uncooked_cake', cookedItemId: 'cake', burntItemId: 'burnt_bread', reqLevel: 40, xp: 180.0, noBurnFire: 99, noBurnRange: 74, rangeOnly: true },
  { id: 'cook_guppy', rawItemId: 'raw_guppy', cookedItemId: 'guppy', burntItemId: 'burnt_fish', reqLevel: 7, xp: 15.0, noBurnFire: 28, noBurnRange: 25 },
  { id: 'cook_cavefish', rawItemId: 'raw_cavefish', cookedItemId: 'cavefish', burntItemId: 'burnt_fish', reqLevel: 20, xp: 24.0, noBurnFire: 45, noBurnRange: 40 },
  { id: 'cook_tetra', rawItemId: 'raw_tetra', cookedItemId: 'tetra', burntItemId: 'burnt_fish', reqLevel: 33, xp: 35.0, noBurnFire: 60, noBurnRange: 55 },
  { id: 'cook_catfish', rawItemId: 'raw_catfish', cookedItemId: 'catfish', burntItemId: 'burnt_fish', reqLevel: 46, xp: 48.0, noBurnFire: 75, noBurnRange: 70 },
];

export const F2P_EXTRA_SMELTING_RECIPES: readonly SmeltingRecipe[] = [
  { id: 'smelt_blurite', barItemId: 'blurite_bar', reqLevel: 10, xp: 8.0, successRate: 1.0, inputs: [{ itemId: 'blurite_ore', qty: 1 }] },
];

// Authentic Bronze Smithing exact OSRS levels (fixes the +1 off-by-one bug across 15/16 Bronze items!)
export const F2P_CORRECTED_BRONZE_SMITHING_LEVELS: Record<string, number> = {
  smith_bronze_dagger: 1,
  smith_bronze_axe: 1,
  smith_bronze_mace: 2,
  smith_bronze_med_helm: 3,
  smith_bronze_sword: 4,
  smith_bronze_nails: 4,
  smith_bronze_scimitar: 5,
  smith_bronze_arrowtips: 5,
  smith_bronze_longsword: 6,
  smith_bronze_full_helm: 7,
  smith_bronze_sq_shield: 8,
  smith_bronze_warhammer: 9,
  smith_bronze_battleaxe: 10,
  smith_bronze_chainbody: 11,
  smith_bronze_kiteshield: 12,
  smith_bronze_2h_sword: 14,
  smith_bronze_plateskirt: 16,
  smith_bronze_platelegs: 16,
  smith_bronze_platebody: 18,
};

// Rebalanced Smithing level overrides (Steel 25-39, Mithril 35-44, Adamant 42-49, Runite 50-63)
// Strictly monotonic across ALL 19 shapes (Bronze < Iron < Steel < Mithril < Adamant < Runite) and within every tier!
export const REBALANCED_SMITHING_LEVELS: Record<string, number> = {
  ...F2P_CORRECTED_BRONZE_SMITHING_LEVELS,
  // Steel (25-39)
  smith_steel_dagger: 25,
  smith_steel_axe: 25,
  smith_steel_mace: 26,
  smith_steel_med_helm: 26,
  smith_steel_sword: 27,
  smith_steel_nails: 27,
  smith_steel_arrowtips: 28,
  smith_steel_scimitar: 29,
  smith_steel_longsword: 30,
  smith_steel_studs: 30,
  smith_steel_full_helm: 31,
  smith_steel_sq_shield: 32,
  smith_steel_warhammer: 33,
  smith_steel_battleaxe: 34,
  smith_steel_chainbody: 35,
  smith_steel_kiteshield: 36,
  smith_steel_2h_sword: 37,
  smith_steel_platelegs: 38,
  smith_steel_plateskirt: 38,
  smith_steel_platebody: 39,
  // Mithril (35-44)
  smith_mithril_dagger: 35,
  smith_mithril_axe: 35,
  smith_mithril_mace: 36,
  smith_mithril_med_helm: 36,
  smith_mithril_sword: 37,
  smith_mithril_nails: 37,
  smith_mithril_arrowtips: 38,
  smith_mithril_scimitar: 38,
  smith_mithril_longsword: 39,
  smith_mithril_full_helm: 39,
  smith_mithril_sq_shield: 40,
  smith_mithril_warhammer: 40,
  smith_mithril_battleaxe: 41,
  smith_mithril_chainbody: 41,
  smith_mithril_kiteshield: 42,
  smith_mithril_2h_sword: 42,
  smith_mithril_platelegs: 43,
  smith_mithril_plateskirt: 43,
  smith_mithril_platebody: 44,
  // Adamant (42-49)
  smith_adamant_dagger: 42,
  smith_adamant_axe: 42,
  smith_adamant_mace: 42,
  smith_adamant_med_helm: 43,
  smith_adamant_sword: 43,
  smith_adamant_nails: 43,
  smith_adamant_arrowtips: 44,
  smith_adamant_scimitar: 44,
  smith_adamant_longsword: 45,
  smith_adamant_full_helm: 45,
  smith_adamant_sq_shield: 45,
  smith_adamant_warhammer: 46,
  smith_adamant_battleaxe: 46,
  smith_adamant_chainbody: 47,
  smith_adamant_kiteshield: 47,
  smith_adamant_2h_sword: 47,
  smith_adamant_platelegs: 48,
  smith_adamant_plateskirt: 48,
  smith_adamant_platebody: 49,
  // Runite (50-63)
  smith_rune_dagger: 50,
  smith_rune_axe: 50,
  smith_rune_mace: 51,
  smith_rune_med_helm: 51,
  smith_rune_sword: 52,
  smith_rune_nails: 52,
  smith_rune_arrowtips: 53,
  smith_rune_scimitar: 54,
  smith_rune_longsword: 55,
  smith_rune_full_helm: 56,
  smith_rune_sq_shield: 57,
  smith_rune_warhammer: 58,
  smith_rune_battleaxe: 59,
  smith_rune_chainbody: 60,
  smith_rune_kiteshield: 60,
  smith_rune_2h_sword: 61,
  smith_rune_platelegs: 62,
  smith_rune_plateskirt: 62,
  smith_rune_platebody: 63,
};

const EXTRA_SMITH_TIERS: readonly { tier: MetalTier; prefix: string; barItemId: string; baseLevel: number; xpPerBar: number }[] = [
  { tier: 'bronze', prefix: 'bronze', barItemId: 'bronze_bar', baseLevel: 0, xpPerBar: 12.5 },
  { tier: 'iron', prefix: 'iron', barItemId: 'iron_bar', baseLevel: 15, xpPerBar: 25.0 },
  { tier: 'steel', prefix: 'steel', barItemId: 'steel_bar', baseLevel: 25, xpPerBar: 37.5 },
  { tier: 'mithril', prefix: 'mithril', barItemId: 'mithril_bar', baseLevel: 35, xpPerBar: 50.0 },
  { tier: 'adamant', prefix: 'adamant', barItemId: 'adamantite_bar', baseLevel: 42, xpPerBar: 62.5 },
  { tier: 'rune', prefix: 'rune', barItemId: 'runite_bar', baseLevel: 50, xpPerBar: 75.0 },
];

export const F2P_EXTRA_SMITHING_RECIPES: readonly SmithingRecipe[] = [
  ...EXTRA_SMITH_TIERS.flatMap((t): SmithingRecipe[] => [
    {
      id: `smith_${t.prefix}_warhammer`,
      barItemId: t.barItemId,
      tier: t.tier,
      outputItemId: `${t.prefix}_warhammer`,
      outputQty: 1,
      barsRequired: 3,
      reqLevel: REBALANCED_SMITHING_LEVELS[`smith_${t.prefix}_warhammer`] ?? Math.min(99, t.baseLevel + 9),
      xp: 3 * t.xpPerBar,
    },
    {
      id: `smith_${t.prefix}_plateskirt`,
      barItemId: t.barItemId,
      tier: t.tier,
      outputItemId: `${t.prefix}_plateskirt`,
      outputQty: 1,
      barsRequired: 3,
      reqLevel: REBALANCED_SMITHING_LEVELS[`smith_${t.prefix}_plateskirt`] ?? Math.min(99, t.baseLevel + 16),
      xp: 3 * t.xpPerBar,
    },
    {
      id: `smith_${t.prefix}_nails`,
      barItemId: t.barItemId,
      tier: t.tier,
      outputItemId: `${t.prefix}_nails`,
      outputQty: 15,
      barsRequired: 1,
      reqLevel: REBALANCED_SMITHING_LEVELS[`smith_${t.prefix}_nails`] ?? Math.min(99, Math.max(4, t.baseLevel + 4)),
      xp: t.xpPerBar,
    },
  ]),
  {
    id: 'smith_steel_studs',
    barItemId: 'steel_bar',
    tier: 'steel',
    outputItemId: 'steel_studs',
    outputQty: 1,
    barsRequired: 1,
    reqLevel: REBALANCED_SMITHING_LEVELS.smith_steel_studs ?? 30,
    xp: 37.5,
  },
];

// Extra Crafting recipes (Coif, Studded Leather, Pottery Wheel & Oven, Jewellery Stringing)
export const F2P_EXTRA_CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  { id: 'craft_coif', kind: 'leather', inputItemId: 'leather', outputItemId: 'coif', outputQty: 1, reqLevel: 38, skill: 'crafting', xp: 37.0 },
  { id: 'craft_studded_body', kind: 'leather', inputItemId: 'leather_body', secondaryItemId: 'steel_studs', outputItemId: 'studded_body', outputQty: 1, reqLevel: 41, skill: 'crafting', xp: 40.0 },
  { id: 'craft_studded_chaps', kind: 'leather', inputItemId: 'leather_chaps', secondaryItemId: 'steel_studs', outputItemId: 'studded_chaps', outputQty: 1, reqLevel: 44, skill: 'crafting', xp: 42.0 },
];

export interface PotteryRecipe {
  id: string;
  stage: 'wheel' | 'oven';
  inputItemId: string;
  outputItemId: string;
  reqLevel: number;
  xp: number;
}

export const F2P_POTTERY_RECIPES: readonly PotteryRecipe[] = [
  { id: 'pottery_shape_pot', stage: 'wheel', inputItemId: 'soft_clay', outputItemId: 'unfired_pot', reqLevel: 1, xp: 6.3 },
  { id: 'pottery_shape_pie_dish', stage: 'wheel', inputItemId: 'soft_clay', outputItemId: 'unfired_pie_dish', reqLevel: 7, xp: 15.0 },
  { id: 'pottery_shape_bowl', stage: 'wheel', inputItemId: 'soft_clay', outputItemId: 'unfired_bowl', reqLevel: 8, xp: 18.0 },
  { id: 'pottery_fire_pot', stage: 'oven', inputItemId: 'unfired_pot', outputItemId: 'pot', reqLevel: 1, xp: 6.3 },
  { id: 'pottery_fire_pie_dish', stage: 'oven', inputItemId: 'unfired_pie_dish', outputItemId: 'pie_dish', reqLevel: 7, xp: 10.0 },
  { id: 'pottery_fire_bowl', stage: 'oven', inputItemId: 'unfired_bowl', outputItemId: 'bowl', reqLevel: 8, xp: 15.0 },
];

export interface JewelleryRecipe {
  id: string;
  barItemId: 'gold_bar' | 'silver_bar';
  mouldItemId: string;
  gemItemId?: string;
  outputItemId: string;
  reqLevel: number;
  xp: number;
}

export const F2P_JEWELLERY_RECIPES: readonly JewelleryRecipe[] = [
  // Rings
  { id: 'jewel_gold_ring', barItemId: 'gold_bar', mouldItemId: 'ring_mould', outputItemId: 'gold_ring', reqLevel: 5, xp: 15.0 },
  { id: 'jewel_sapphire_ring', barItemId: 'gold_bar', mouldItemId: 'ring_mould', gemItemId: 'sapphire', outputItemId: 'sapphire_ring', reqLevel: 20, xp: 40.0 },
  { id: 'jewel_emerald_ring', barItemId: 'gold_bar', mouldItemId: 'ring_mould', gemItemId: 'emerald', outputItemId: 'emerald_ring', reqLevel: 27, xp: 55.0 },
  { id: 'jewel_ruby_ring', barItemId: 'gold_bar', mouldItemId: 'ring_mould', gemItemId: 'ruby', outputItemId: 'ruby_ring', reqLevel: 34, xp: 70.0 },
  { id: 'jewel_diamond_ring', barItemId: 'gold_bar', mouldItemId: 'ring_mould', gemItemId: 'diamond', outputItemId: 'diamond_ring', reqLevel: 43, xp: 85.0 },
  // Necklaces
  { id: 'jewel_gold_necklace', barItemId: 'gold_bar', mouldItemId: 'necklace_mould', outputItemId: 'gold_necklace', reqLevel: 6, xp: 20.0 },
  { id: 'jewel_sapphire_necklace', barItemId: 'gold_bar', mouldItemId: 'necklace_mould', gemItemId: 'sapphire', outputItemId: 'sapphire_necklace', reqLevel: 22, xp: 55.0 },
  { id: 'jewel_emerald_necklace', barItemId: 'gold_bar', mouldItemId: 'necklace_mould', gemItemId: 'emerald', outputItemId: 'emerald_necklace', reqLevel: 29, xp: 60.0 },
  { id: 'jewel_ruby_necklace', barItemId: 'gold_bar', mouldItemId: 'necklace_mould', gemItemId: 'ruby', outputItemId: 'ruby_necklace', reqLevel: 40, xp: 75.0 },
  { id: 'jewel_diamond_necklace', barItemId: 'gold_bar', mouldItemId: 'necklace_mould', gemItemId: 'diamond', outputItemId: 'diamond_necklace', reqLevel: 56, xp: 90.0 },
  // Amulets (unstrung -> string with Ball of wool for +4 Crafting XP)
  { id: 'jewel_gold_amulet_u', barItemId: 'gold_bar', mouldItemId: 'amulet_mould', outputItemId: 'gold_amulet_u', reqLevel: 8, xp: 30.0 },
  { id: 'jewel_sapphire_amulet_u', barItemId: 'gold_bar', mouldItemId: 'amulet_mould', gemItemId: 'sapphire', outputItemId: 'sapphire_amulet_u', reqLevel: 24, xp: 65.0 },
  { id: 'jewel_emerald_amulet_u', barItemId: 'gold_bar', mouldItemId: 'amulet_mould', gemItemId: 'emerald', outputItemId: 'emerald_amulet_u', reqLevel: 31, xp: 70.0 },
  { id: 'jewel_ruby_amulet_u', barItemId: 'gold_bar', mouldItemId: 'amulet_mould', gemItemId: 'ruby', outputItemId: 'ruby_amulet_u', reqLevel: 50, xp: 85.0 },
  { id: 'jewel_diamond_amulet_u', barItemId: 'gold_bar', mouldItemId: 'amulet_mould', gemItemId: 'diamond', outputItemId: 'diamond_amulet_u', reqLevel: 70, xp: 100.0 },
  // Silverware (Holy Symbol, Unholy Symbol, Silver Tiara)
  { id: 'jewel_unstrung_symbol', barItemId: 'silver_bar', mouldItemId: 'holy_mould', outputItemId: 'unstrung_symbol', reqLevel: 16, xp: 50.0 },
  { id: 'jewel_unstrung_emblem', barItemId: 'silver_bar', mouldItemId: 'unholy_mould', outputItemId: 'unstrung_emblem', reqLevel: 17, xp: 50.0 },
  { id: 'jewel_silver_tiara', barItemId: 'silver_bar', mouldItemId: 'tiara_mould', outputItemId: 'silver_tiara', reqLevel: 23, xp: 52.5 },
];

export const F2P_AMULET_STRING_MAP: Record<string, string> = {
  gold_amulet_u: 'gold_amulet',
  sapphire_amulet_u: 'sapphire_amulet',
  emerald_amulet_u: 'emerald_amulet',
  ruby_amulet_u: 'ruby_amulet',
  diamond_amulet_u: 'diamond_amulet',
  unstrung_symbol: 'unblessed_symbol',
  unstrung_emblem: 'unholy_symbol',
};

// ============================================================================
// 11. EXTRA GATHERING TABLES (CLAY/BLURITE/BARRONITE, MAPLE, PIKE, MIND ALTAR)
// ============================================================================
export const F2P_EXTRA_MINING_ROCKS: Record<string, MiningRockDef> = {
  clay: { id: 'clay', name: 'Clay rocks', prospectText: 'This rock contains clay.', reqLevel: 1, xp: 5.0, low: 128, high: 255, respawnTicks: 2, oreItemId: 'clay' },
  blurite: { id: 'blurite', name: 'Blurite rocks', prospectText: 'This rock contains shimmering blurite ore.', reqLevel: 10, xp: 17.5, low: 64, high: 210, respawnTicks: 42, oreItemId: 'blurite_ore' },
  limestone: { id: 'limestone', name: 'Limestone rocks', prospectText: 'This rock contains pale limestone.', reqLevel: 10, xp: 26.5, low: 80, high: 230, respawnTicks: 15, oreItemId: 'limestone' },
  barronite: { id: 'barronite', name: 'Barronite rocks', prospectText: 'This rock contains glowing Barronite veins.', reqLevel: 14, xp: 16.0, low: 72, high: 220, respawnTicks: 10, oreItemId: 'barronite_deposit' },
};

export const F2P_EXTRA_WOODCUTTING_TREES: Record<string, WoodcuttingTreeDef> = {
  maple: { id: 'yew' as unknown as WoodcuttingTreeDef['id'], name: 'Maple', reqLevel: 45, xp: 100.0, low: 10, high: 36, depleteChance: 0.125, respawnTicks: 59, logItemId: 'maple_logs' },
  dead: { id: 'regular', name: 'Dead tree', reqLevel: 1, xp: 25.0, low: 64, high: 200, depleteChance: 1.0, respawnTicks: 15, logItemId: 'logs' },
  evergreen: { id: 'regular', name: 'Evergreen', reqLevel: 1, xp: 25.0, low: 64, high: 200, depleteChance: 1.0, respawnTicks: 15, logItemId: 'logs' },
};

export const F2P_EXTRA_FISHING_METHODS: Record<string, FishingMethodDef> = {
  river_bait: {
    id: 'bait',
    action: 'Bait',
    toolItemId: 'fishing_rod',
    baitItemId: 'fishing_bait',
    animId: 'fish_rod',
    catches: [{ itemId: 'raw_pike', reqLevel: 25, xp: 60.0, low: 16, high: 96 }],
  },
  camdozaal: {
    id: 'net',
    action: 'Net',
    toolItemId: 'small_fishing_net',
    animId: 'fish_net',
    catches: [
      { itemId: 'raw_catfish', reqLevel: 46, xp: 40.0, low: 12, high: 64 },
      { itemId: 'raw_tetra', reqLevel: 33, xp: 30.0, low: 18, high: 96 },
      { itemId: 'raw_cavefish', reqLevel: 20, xp: 20.0, low: 24, high: 128 },
      { itemId: 'raw_guppy', reqLevel: 7, xp: 12.0, low: 40, high: 192 },
    ],
  },
};

export interface ExtendedRunecraftAltarDef {
  id: 'air' | 'mind' | 'water' | 'earth' | 'fire' | 'body';
  name: string;
  runeId: string;
  talismanId: string;
  tiaraId: string;
  reqLevel: number;
  xpPerEssence: number;
  tiaraXp: number;
  multiplierStep: number; // +1x per N Runecraft levels
}

export const F2P_ALL_6_RUNECRAFT_ALTARS: Record<string, ExtendedRunecraftAltarDef> = {
  air: { id: 'air', name: 'Air Altar', runeId: 'air_rune', talismanId: 'air_talisman', tiaraId: 'air_tiara', reqLevel: 1, xpPerEssence: 5.0, tiaraXp: 25.0, multiplierStep: 11 },
  mind: { id: 'mind', name: 'Mind Altar', runeId: 'mind_rune', talismanId: 'mind_talisman', tiaraId: 'mind_tiara', reqLevel: 2, xpPerEssence: 5.5, tiaraXp: 27.5, multiplierStep: 14 },
  water: { id: 'water', name: 'Water Altar', runeId: 'water_rune', talismanId: 'water_talisman', tiaraId: 'water_tiara', reqLevel: 5, xpPerEssence: 6.0, tiaraXp: 30.0, multiplierStep: 19 },
  earth: { id: 'earth', name: 'Earth Altar', runeId: 'earth_rune', talismanId: 'earth_talisman', tiaraId: 'earth_tiara', reqLevel: 9, xpPerEssence: 6.5, tiaraXp: 32.5, multiplierStep: 26 },
  fire: { id: 'fire', name: 'Fire Altar', runeId: 'fire_rune', talismanId: 'fire_talisman', tiaraId: 'fire_tiara', reqLevel: 14, xpPerEssence: 7.0, tiaraXp: 35.0, multiplierStep: 35 },
  body: { id: 'body', name: 'Body Altar', runeId: 'body_rune', talismanId: 'body_talisman', tiaraId: 'body_tiara', reqLevel: 20, xpPerEssence: 7.5, tiaraXp: 37.5, multiplierStep: 46 },
};

// Authentic Clue Scroll Casket Reward Table (Beginner loot, uniques, Trimmed (t)/(g) & God Armour!)
export const F2P_AUTHENTIC_BEGINNER_CLUE_REWARDS: readonly {
  itemId: string;
  minQty: number;
  maxQty: number;
  weight: number;
}[] = [
  // Common Treasure Trail loot
  { itemId: 'coins', minQty: 150, maxQty: 1200, weight: 22 },
  { itemId: 'air_rune', minQty: 15, maxQty: 40, weight: 10 },
  { itemId: 'mind_rune', minQty: 15, maxQty: 40, weight: 10 },
  { itemId: 'water_rune', minQty: 15, maxQty: 40, weight: 8 },
  { itemId: 'earth_rune', minQty: 15, maxQty: 40, weight: 8 },
  { itemId: 'fire_rune', minQty: 15, maxQty: 40, weight: 8 },
  { itemId: 'body_rune', minQty: 10, maxQty: 30, weight: 6 },
  { itemId: 'nature_rune', minQty: 5, maxQty: 15, weight: 6 },
  { itemId: 'law_rune', minQty: 5, maxQty: 15, weight: 6 },
  { itemId: 'shrimps', minQty: 5, maxQty: 14, weight: 7 },
  { itemId: 'sardine', minQty: 5, maxQty: 12, weight: 7 },
  { itemId: 'herring', minQty: 5, maxQty: 12, weight: 7 },
  { itemId: 'cabbage', minQty: 5, maxQty: 12, weight: 6 },
  { itemId: 'shortbow', minQty: 1, maxQty: 1, weight: 5 },
  { itemId: 'oak_shortbow', minQty: 1, maxQty: 1, weight: 5 },
  { itemId: 'leather_body', minQty: 1, maxQty: 1, weight: 5 },
  { itemId: 'steel_full_helm', minQty: 1, maxQty: 1, weight: 5 },
  { itemId: 'steel_longsword', minQty: 1, maxQty: 1, weight: 5 },
  { itemId: 'black_pickaxe', minQty: 1, maxQty: 1, weight: 4 },
  // Iconic Authentic Beginner Clue Uniques!
  { itemId: 'mole_slippers', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'frog_slippers', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'bear_feet', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'demon_feet', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'shoulder_parrot', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'jester_cape', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'monk_robe_top_t', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'monk_robe_bottom_t', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'amulet_of_defence_t', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'sandwich_lady_hat', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'sandwich_lady_top', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'sandwich_lady_bottom', minQty: 1, maxQty: 1, weight: 3 },
  { itemId: 'rune_scimitar_guthix', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'rune_scimitar_saradomin', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'rune_scimitar_zamorak', minQty: 1, maxQty: 1, weight: 2 },
  // Black Trimmed (t) & Gold-Trimmed (g) Armour (Rare Treasure Trail Uniques)
  { itemId: 'black_full_helm_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_platebody_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_platelegs_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_kiteshield_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_full_helm_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_platebody_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_platelegs_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'black_kiteshield_g', minQty: 1, maxQty: 1, weight: 2 },
  // Adamant Trimmed (t) & Gold-Trimmed (g) Armour (Rare Treasure Trail Uniques)
  { itemId: 'adamant_full_helm_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_platebody_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_platelegs_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_kiteshield_t', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_full_helm_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_platebody_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_platelegs_g', minQty: 1, maxQty: 1, weight: 2 },
  { itemId: 'adamant_kiteshield_g', minQty: 1, maxQty: 1, weight: 2 },
  // Rune Trimmed (t) & Gold-Trimmed (g) Armour (Very Rare Prestige Uniques)
  { itemId: 'rune_full_helm_t', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_platebody_t', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_platelegs_t', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_kiteshield_t', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_full_helm_g', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_platebody_g', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_platelegs_g', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'rune_kiteshield_g', minQty: 1, maxQty: 1, weight: 1 },
  // God Rune Armour Sets — Saradomin, Zamorak & Guthix (Very Rare Prestige Uniques)
  { itemId: 'saradomin_full_helm', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'saradomin_platebody', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'saradomin_platelegs', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'saradomin_kiteshield', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'zamorak_full_helm', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'zamorak_platebody', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'zamorak_platelegs', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'zamorak_kiteshield', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'guthix_full_helm', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'guthix_platebody', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'guthix_platelegs', minQty: 1, maxQty: 1, weight: 1 },
  { itemId: 'guthix_kiteshield', minQty: 1, maxQty: 1, weight: 1 },
];

/**
 * Clean 1-call registry merger for shared/items.ts or server startup:
 * Injects all F2P expansion items into ITEMS_BY_ID / ITEMS_BY_NUMERIC_ID and applies
 * authentic value/speed/stat corrections to existing items without duplicating any ID.
 */
export function registerF2pItemExpansion(
  itemsById: Record<string, ItemDef>,
  itemsByNumericId?: Record<number, ItemDef>
): number {
  let added = 0;
  for (const item of F2P_EXPANSION_ITEMS) {
    if (!itemsById[item.id]) {
      itemsById[item.id] = item;
      if (itemsByNumericId) {
        itemsByNumericId[item.numericId] = item;
      }
      added++;
    }
  }
  for (const [id, patch] of Object.entries(F2P_EXISTING_ITEM_PATCHES)) {
    const target = itemsById[id];
    if (!target) continue;
    if (patch.value !== undefined) target.value = patch.value;
    if (patch.highAlch !== undefined) target.highAlch = patch.highAlch;
    if (patch.lowAlch !== undefined) target.lowAlch = patch.lowAlch;
    if (patch.attackSpeed !== undefined) target.attackSpeed = patch.attackSpeed;
    if (patch.attackRange !== undefined) target.attackRange = patch.attackRange;
    if ('infiniteRune' in patch) target.infiniteRune = patch.infiniteRune;
    if ('specialAttack' in patch) target.specialAttack = patch.specialAttack;
    if (patch.edibleNextItemId !== undefined) target.edibleNextItemId = patch.edibleNextItemId;
    if (patch.bonuses) target.bonuses = { ...(target.bonuses ?? {}), ...patch.bonuses };
    if (patch.reqLevels) target.reqLevels = { ...patch.reqLevels };
  }
  return added;
}

// Re-export RunecraftAltarDef type helper for callers
export type { RunecraftAltarDef, EquipmentSlot, WeaponStyle };
